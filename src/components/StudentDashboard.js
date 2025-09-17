// src/components/StudentDashboard.jsx - FIXED with codec preferences
import React, { useState, useEffect, useRef } from 'react';
import { connectSocket, disconnectSocket, joinAsStudent, socket } from '../socket';
import './StudentDashboard.css';

const StudentDashboard = () => {
  const [studentId, setStudentId] = useState('');
  const [roomId, setRoomId] = useState('room-001');
  const [studentName, setStudentName] = useState('');
  const [isJoined, setIsJoined] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [debugInfo, setDebugInfo] = useState('');
  
  const localVideoRef = useRef(null);
  const screenVideoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const cameraPCRef = useRef(null);
  const screenPCRef = useRef(null);

  useEffect(() => {
    connectSocket();

    socket.on('connect', () => {
      setConnectionStatus('connected');
    });

    socket.on('disconnect', () => {
      setConnectionStatus('disconnected');
      setIsJoined(false);
    });

    return () => {
      cleanupStreams();
      disconnectSocket();
    };
  }, []);

  const handleJoinRoom = () => {
    if (!studentId || !studentName || !roomId) {
      alert('Please fill all required fields');
      return;
    }

    joinAsStudent({
      studentId: studentId,
      roomId: roomId,
      name: studentName
    });

    setIsJoined(true);
  };

  // Function to force specific codec preferences [web:130][web:168]
  const setCodecPreferences = (peerConnection, preferredCodec = 'video/H264') => {
    try {
      const transceivers = peerConnection.getTransceivers();
      
      transceivers.forEach(transceiver => {
        const kind = transceiver.sender?.track?.kind;
        
        if (kind === 'video') {
          // Get supported codecs [web:168]
          const capabilities = RTCRtpSender.getCapabilities('video');
          
          if (capabilities) {
            // Prefer H264 for better MediaMTX compatibility [web:164]
            const codecs = capabilities.codecs.slice().sort((a, b) => {
              const codecA = a.mimeType.toLowerCase();
              const codecB = b.mimeType.toLowerCase();
              
              // H264 gets highest priority for MediaMTX [web:170]
              if (codecA.includes('h264')) return -1;
              if (codecB.includes('h264')) return 1;
              if (codecA.includes('vp8')) return -1;
              if (codecB.includes('vp8')) return 1;
              if (codecA.includes('vp9')) return -1;
              if (codecB.includes('vp9')) return 1;
              return 0;
            });
            
            console.log('Setting codec preferences:', codecs.map(c => c.mimeType));
            transceiver.setCodecPreferences(codecs);
            setDebugInfo(`Codec preferences set: ${codecs[0]?.mimeType}`);
          }
        } else if (kind === 'audio') {
          // Audio codec preferences for MediaMTX [web:173]
          const capabilities = RTCRtpSender.getCapabilities('audio');
          
          if (capabilities) {
            const codecs = capabilities.codecs.slice().sort((a, b) => {
              const codecA = a.mimeType.toLowerCase();
              const codecB = b.mimeType.toLowerCase();
              
              // Opus has best MediaMTX support [web:164]
              if (codecA.includes('opus')) return -1;
              if (codecB.includes('opus')) return 1;
              return 0;
            });
            
            transceiver.setCodecPreferences(codecs);
          }
        }
      });
    } catch (error) {
      console.error('Error setting codec preferences:', error);
      setDebugInfo('Codec preference error: ' + error.message);
    }
  };

  // Fixed camera streaming with codec control [web:169]
  const handleStartCamera = async () => {
    try {
      console.log('🎥 Starting camera with codec preferences...');
      setDebugInfo('Starting camera with H264 codec preference...');
      
      // Enhanced constraints for H264 compatibility [web:169]
      const constraints = {
        video: {
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 30, max: 30 }, // Fixed frame rate for better encoding [web:170]
          facingMode: 'user'
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000 // Standard for Opus [web:173]
        }
      };

      const userStream = await navigator.mediaDevices.getUserMedia(constraints);
      console.log('✅ Camera stream obtained:', userStream);
      
      // Verify video tracks
      const videoTracks = userStream.getVideoTracks();
      const audioTracks = userStream.getAudioTracks();
      setDebugInfo(`Stream active: ${videoTracks.length} video, ${audioTracks.length} audio tracks`);

      cameraStreamRef.current = userStream;

      // Set video element
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = userStream;
        localVideoRef.current.onloadedmetadata = () => {
          localVideoRef.current.play().catch(e => {
            console.error('Video play failed:', e);
          });
        };
      }

      // Create peer connection
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ],
        iceCandidatePoolSize: 10
      });
      cameraPCRef.current = pc;

      // Add tracks first
      userStream.getTracks().forEach(track => {
        console.log(`Adding track: ${track.kind}, enabled: ${track.enabled}`);
        pc.addTrack(track, userStream);
      });

      // CRITICAL: Set codec preferences AFTER adding tracks [web:130]
      setCodecPreferences(pc);

      // Connection monitoring
      pc.onconnectionstatechange = () => {
        console.log('Camera PC connection state:', pc.connectionState);
        setDebugInfo(`Camera connection: ${pc.connectionState}`);
      };

      pc.oniceconnectionstatechange = () => {
        console.log('Camera ICE state:', pc.iceConnectionState);
      };

      // Create offer with explicit codec support [web:168]
      const offer = await pc.createOffer({
        offerToReceiveAudio: false, // Only send, don't receive
        offerToReceiveVideo: false
      });
      
      await pc.setLocalDescription(offer);
      console.log('📤 Camera offer created with codec preferences');

      // Log SDP for debugging [web:164]
      console.log('Camera SDP:', offer.sdp.split('\n').filter(line => 
        line.includes('a=rtpmap') || line.includes('m=video') || line.includes('m=audio')
      ));

      // Send to MediaMTX
      const streamName = `${studentId}_camera`;
      const response = await fetch(`http://localhost:8889/${streamName}/whip`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/sdp',
        },
        body: offer.sdp
      });

      if (response.ok) {
        const answerSdp = await response.text();
        console.log('📥 MediaMTX answer received');
        
        await pc.setRemoteDescription({
          type: 'answer',
          sdp: answerSdp
        });

        setCameraActive(true);
        setDebugInfo('✅ Camera stream published with H264 codec!');
        
        socket.emit('stream-published', {
          studentId: studentId,
          streamType: 'camera',
          streamName: streamName,
          viewUrl: `http://localhost:8888/${streamName}`
        });

      } else {
        const errorText = await response.text();
        throw new Error(`MediaMTX WHIP failed: ${response.status} - ${errorText}`);
      }

    } catch (error) {
      console.error('❌ Camera streaming failed:', error);
      setDebugInfo('❌ Camera failed: ' + error.message);
      alert('Camera failed: ' + error.message);
    }
  };

  // Fixed screen sharing with codec control [web:169]
  const handleStartScreenShare = async () => {
    try {
      console.log('🖥️ Starting screen share with codec preferences...');
      setDebugInfo('Starting screen share with H264 preference...');
      
      // Screen share constraints optimized for H264 [web:169]
      const constraints = {
        video: {
          cursor: "always",
          width: { ideal: 1920, max: 1920 },
          height: { ideal: 1080, max: 1080 },
          frameRate: { ideal: 15, max: 30 } // Lower frame rate for screen content [web:170]
        },
        audio: false // No audio for screen share to avoid codec issues [web:164]
      };

      const screenStream = await navigator.mediaDevices.getDisplayMedia(constraints);
      console.log('✅ Screen stream obtained:', screenStream);

      // Verify tracks
      const videoTracks = screenStream.getVideoTracks();
      setDebugInfo(`Screen stream: ${videoTracks.length} video tracks`);

      screenStreamRef.current = screenStream;

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = screenStream;
        screenVideoRef.current.onloadedmetadata = () => {
          screenVideoRef.current.play().catch(e => {
            console.error('Screen video play failed:', e);
          });
        };
      }

      // Handle screen share end
      screenStream.getVideoTracks()[0].onended = () => {
        handleStopScreenShare();
      };

      // Create peer connection
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ],
        iceCandidatePoolSize: 10
      });
      screenPCRef.current = pc;

      // Add tracks
      screenStream.getTracks().forEach(track => {
        console.log(`Adding screen track: ${track.kind}`);
        pc.addTrack(track, screenStream);
      });

      // Set codec preferences for screen share [web:130]
      setCodecPreferences(pc);

      // Connection monitoring
      pc.onconnectionstatechange = () => {
        console.log('Screen PC connection state:', pc.connectionState);
        setDebugInfo(`Screen connection: ${pc.connectionState}`);
      };

      // Create offer
      const offer = await pc.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false
      });
      
      await pc.setLocalDescription(offer);
      console.log('📤 Screen offer created with codec preferences');

      // Send to MediaMTX
      const streamName = `${studentId}_screen`;
      const response = await fetch(`http://localhost:8889/${streamName}/whip`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/sdp',
        },
        body: offer.sdp
      });

      if (response.ok) {
        const answerSdp = await response.text();
        console.log('📥 MediaMTX screen answer received');
        
        await pc.setRemoteDescription({
          type: 'answer',
          sdp: answerSdp
        });

        setScreenActive(true);
        setDebugInfo('✅ Screen share published with H264 codec!');
        
        socket.emit('stream-published', {
          studentId: studentId,
          streamType: 'screen',
          streamName: streamName,
          viewUrl: `http://localhost:8888/${streamName}`
        });

      } else {
        const errorText = await response.text();
        throw new Error(`MediaMTX WHIP failed: ${response.status} - ${errorText}`);
      }

    } catch (error) {
      console.error('❌ Screen sharing failed:', error);
      setDebugInfo('❌ Screen share failed: ' + error.message);
      
      if (error.name === 'NotAllowedError') {
        alert('Screen sharing permission denied. Please allow and try again.');
      } else {
        alert('Screen share failed: ' + error.message);
      }
    }
  };

  const handleStopCamera = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(track => track.stop());
      cameraStreamRef.current = null;
    }
    if (cameraPCRef.current) {
      cameraPCRef.current.close();
      cameraPCRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setDebugInfo('Camera stopped');
    
    socket.emit('stream-stopped', {
      studentId: studentId,
      streamType: 'camera'
    });
  };

  const handleStopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }
    if (screenPCRef.current) {
      screenPCRef.current.close();
      screenPCRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenActive(false);
    setDebugInfo('Screen share stopped');
    
    socket.emit('stream-stopped', {
      studentId: studentId,
      streamType: 'screen'
    });
  };

  const cleanupStreams = () => {
    handleStopCamera();
    handleStopScreenShare();
  };

  const handleLeaveRoom = () => {
    cleanupStreams();
    setIsJoined(false);
    disconnectSocket();
  };

  // Debug function to check codec support
  const checkCodecSupport = async () => {
    try {
      const senderCaps = RTCRtpSender.getCapabilities('video');
      const receiverCaps = RTCRtpReceiver.getCapabilities('video');
      
      console.log('Sender Video Codecs:', senderCaps?.codecs?.map(c => c.mimeType));
      console.log('Receiver Video Codecs:', receiverCaps?.codecs?.map(c => c.mimeType));
      
      const audioSenderCaps = RTCRtpSender.getCapabilities('audio');
      console.log('Audio Codecs:', audioSenderCaps?.codecs?.map(c => c.mimeType));
      
      setDebugInfo(`Browser supports: ${senderCaps?.codecs?.length} video codecs, ${audioSenderCaps?.codecs?.length} audio codecs`);
    } catch (error) {
      console.error('Codec check failed:', error);
      setDebugInfo('Codec check failed: ' + error.message);
    }
  };

  return (
    <div className="student-dashboard">
      <div className={`connection-status ${connectionStatus}`}>
        <span className="status-indicator"></span>
        Connection: {connectionStatus}
      </div>

      {!isJoined && (
        <div className="login-container">
          <div className="login-form">
            <h2>Student Login - Codec Fixed</h2>
            
            <div className="form-group">
              <label>Student ID:</label>
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="Enter your student ID"
                required
              />
            </div>

            <div className="form-group">
              <label>Student Name:</label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Enter your name"
                required
              />
            </div>

            <div className="form-group">
              <label>Room ID:</label>
              <input
                type="text"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="Enter room ID"
                required
              />
            </div>

            <button 
              onClick={handleJoinRoom}
              className="join-btn"
              disabled={connectionStatus !== 'connected'}
            >
              Join Exam Room
            </button>

            <button 
              onClick={checkCodecSupport}
              className="test-btn"
              style={{ marginTop: '10px', background: '#17a2b8' }}
            >
              Check Codec Support
            </button>
          </div>
        </div>
      )}

      {isJoined && (
        <div className="dashboard-container">
          <div className="dashboard-header">
            <h2>Exam Dashboard - H264 Codec Optimized</h2>
            <div className="student-info">
              <span>Student: {studentName}</span>
              <span>ID: {studentId}</span>
              <span>Room: {roomId}</span>
            </div>
            <button onClick={handleLeaveRoom} className="leave-btn">
              Leave Room
            </button>
          </div>

          <div className="streams-container">
            {/* Camera Stream */}
            <div className="stream-section">
              <div className="stream-header">
                <h3>Camera Feed (H264)</h3>
                <div className={`status-badge ${cameraActive ? 'active' : 'inactive'}`}>
                  {cameraActive ? 'H264 Streaming' : 'Not Streaming'}
                </div>
              </div>
              
              <div className="video-container">
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="video-element"
                  style={{ 
                    width: '100%', 
                    height: '300px', 
                    backgroundColor: '#000',
                    objectFit: 'cover'
                  }}
                />
                {!cameraActive && (
                  <div className="video-placeholder">
                    <p>Click Start Camera (H264 optimized)</p>
                  </div>
                )}
              </div>

              <div className="stream-controls">
                {!cameraActive ? (
                  <button onClick={handleStartCamera} className="start-btn">
                    Start Camera (H264)
                  </button>
                ) : (
                  <button onClick={handleStopCamera} className="stop-btn">
                    Stop Camera
                  </button>
                )}
              </div>

              {cameraActive && (
                <div className="stream-info">
                  <p>📺 <strong>View:</strong> <a href={`http://localhost:8888/${studentId}_camera`} target="_blank" rel="noopener noreferrer">
                    MediaMTX Interface
                  </a></p>
                </div>
              )}
            </div>

            {/* Screen Share */}
            <div className="stream-section">
              <div className="stream-header">
                <h3>Screen Share (H264)</h3>
                <div className={`status-badge ${screenActive ? 'active' : 'inactive'}`}>
                  {screenActive ? 'H264 Sharing' : 'Not Sharing'}
                </div>
              </div>
              
              <div className="video-container">
                <video
                  ref={screenVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="video-element"
                  style={{ 
                    width: '100%', 
                    height: '300px', 
                    backgroundColor: '#000',
                    objectFit: 'contain'
                  }}
                />
                {!screenActive && (
                  <div className="video-placeholder">
                    <p>Click Share Screen (H264 optimized)</p>
                  </div>
                )}
              </div>

              <div className="stream-controls">
                {!screenActive ? (
                  <button onClick={handleStartScreenShare} className="start-btn">
                    Share Screen (H264)
                  </button>
                ) : (
                  <button onClick={handleStopScreenShare} className="stop-btn">
                    Stop Sharing
                  </button>
                )}
              </div>

              {screenActive && (
                <div className="stream-info">
                  <p>📺 <strong>View:</strong> <a href={`http://localhost:8888/${studentId}_screen`} target="_blank" rel="noopener noreferrer">
                    MediaMTX Interface
                  </a></p>
                </div>
              )}
            </div>
          </div>

          {/* Debug Information */}
          <div className="debug-section">
            <h4>Codec Debug Information</h4>
            <div className="debug-info" style={{ 
              padding: '10px', 
              background: '#f8f9fa', 
              borderRadius: '5px',
              fontFamily: 'monospace',
              fontSize: '12px',
              wordBreak: 'break-word'
            }}>
              {debugInfo || 'Click "Check Codec Support" to see available codecs...'}
            </div>
            
            <div className="debug-actions" style={{ marginTop: '10px' }}>
              <button 
                onClick={checkCodecSupport}
                className="test-btn"
                style={{ background: '#17a2b8', color: 'white', padding: '5px 10px', marginRight: '10px' }}
              >
                Check Codec Support
              </button>
              <a href="chrome://webrtc-internals" target="_blank" rel="noopener noreferrer" style={{ color: '#007bff' }}>
                WebRTC Internals
              </a>
            </div>
            
            <div className="quick-links" style={{ marginTop: '10px' }}>
              <p><strong>MediaMTX:</strong> <a href="http://localhost:8888" target="_blank" rel="noopener noreferrer">http://localhost:8888</a></p>
              <p><strong>Expected Codecs:</strong> H264 (video), Opus (audio)</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentDashboard;
