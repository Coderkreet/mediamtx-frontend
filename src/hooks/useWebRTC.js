// src/hooks/useWebRTC.js
import { useState, useRef, useCallback } from 'react';
import { socket, sendOffer, sendICECandidate } from '../socket';

const useWebRTC = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  
  const peerConnectionsRef = useRef({});
  const localVideoRef = useRef(null);

  // WebRTC configuration [web:9]
  const configuration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  // Create peer connection
  const createPeerConnection = useCallback((streamId, streamType) => {
    const connectionId = `${streamId}_${streamType}`;
    
    if (peerConnectionsRef.current[connectionId]) {
      return peerConnectionsRef.current[connectionId];
    }

    const peerConnection = new RTCPeerConnection(configuration);
    peerConnectionsRef.current[connectionId] = peerConnection;

    // ICE candidate handling [web:52]
    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        sendICECandidate({
          candidate: event.candidate,
          targetId: streamId,
          senderType: 'student',
          streamType: streamType
        });
      }
    };

    // Handle incoming streams
    peerConnection.ontrack = (event) => {
      setRemoteStreams(prev => ({
        ...prev,
        [connectionId]: event.streams[0]
      }));
    };

    return peerConnection;
  }, []);

  // Start camera stream [web:52]
  const startCamera = useCallback(async (studentId, roomId) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720 },
        audio: true
      });

      setLocalStream(stream);
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Create peer connection for camera stream
      const peerConnection = createPeerConnection(studentId, 'camera');
      
      // Add tracks to peer connection
      stream.getTracks().forEach(track => {
        peerConnection.addTrack(track, stream);
      });

      // Create and send offer
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      sendOffer({
        offer: offer,
        studentId: studentId,
        streamType: 'camera',
        roomId: roomId
      });

      return { success: true, stream };
    } catch (error) {
      console.error('Camera start error:', error);
      return { success: false, error: error.message };
    }
  }, [createPeerConnection]);

  // Start screen share [web:53]
  const startScreenShare = useCallback(async (studentId, roomId) => {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" },
        audio: false
      });

      // Create peer connection for screen stream
      const peerConnection = createPeerConnection(studentId, 'screen');
      
      // Add tracks to peer connection
      screenStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, screenStream);
      });

      // Handle screen share stop
      screenStream.getVideoTracks()[0].onended = () => {
        console.log('Screen share stopped');
      };

      // Create and send offer
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      sendOffer({
        offer: offer,
        studentId: studentId,
        streamType: 'screen',
        roomId: roomId
      });

      return { success: true, stream: screenStream };
    } catch (error) {
      console.error('Screen share error:', error);
      return { success: false, error: error.message };
    }
  }, [createPeerConnection]);

  // Stop all streams
  const stopAllStreams = useCallback(() => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }

    Object.values(peerConnectionsRef.current).forEach(pc => {
      pc.close();
    });

    peerConnectionsRef.current = {};
    setRemoteStreams({});
    setIsConnected(false);
  }, [localStream]);

  return {
    isConnected,
    localStream,
    remoteStreams,
    localVideoRef,
    startCamera,
    startScreenShare,
    stopAllStreams,
    createPeerConnection
  };
};

export default useWebRTC;
