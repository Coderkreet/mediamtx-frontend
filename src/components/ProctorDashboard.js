// src/components/ProctorDashboard.jsx - Simplified for MediaMTX viewing
import React, { useState, useEffect } from 'react';
import { connectSocket, disconnectSocket, joinAsProctor, socket } from '../socket';
import './ProctorDashboard.css';

const ProctorDashboard = () => {
  const [proctorId, setProctorId] = useState('');
  const [proctorName, setProctorName] = useState('');
  const [roomId, setRoomId] = useState('room-001');
  const [isJoined, setIsJoined] = useState(false);
  const [students, setStudents] = useState([]);
  const [availableStreams, setAvailableStreams] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');

  useEffect(() => {
    connectSocket();

    socket.on('connect', () => {
      setConnectionStatus('connected');
    });

    socket.on('active-students', (studentsData) => {
      setStudents(studentsData);
    });

    socket.on('student-joined', (studentData) => {
      setStudents(prev => {
        const existing = prev.find(s => s.id === studentData.id);
        if (existing) {
          return prev.map(s => s.id === studentData.id ? studentData : s);
        }
        return [...prev, studentData];
      });
    });

    // Listen for stream publications [web:115]
    socket.on('stream-published', (data) => {
      const { studentId, streamType, streamName, viewUrl } = data;
      console.log(`📺 New stream available: ${streamName}`);
      
      setAvailableStreams(prev => {
        const existing = prev.find(s => s.streamName === streamName);
        if (existing) return prev;
        
        return [...prev, {
          studentId,
          streamType,
          streamName,
          viewUrl,
          timestamp: new Date()
        }];
      });
    });

    socket.on('stream-stopped', (data) => {
      const { studentId, streamType } = data;
      const streamName = `${studentId}_${streamType}`;
      
      setAvailableStreams(prev => 
        prev.filter(s => s.streamName !== streamName)
      );
    });

    return () => {
      disconnectSocket();
    };
  }, []);

  const handleJoinRoom = () => {
    if (!proctorId || !proctorName || !roomId) {
      alert('Please fill all required fields');
      return;
    }

    joinAsProctor({
      proctorId: proctorId,
      roomId: roomId,
      name: proctorName
    });

    setIsJoined(true);
  };

  return (
    <div className="proctor-dashboard">
      <div className={`connection-status ${connectionStatus}`}>
        <span className="status-indicator"></span>
        Connection: {connectionStatus}
      </div>

      {!isJoined && (
        <div className="login-container">
          <div className="login-form">
            <h2>Proctor Login</h2>
            
            <div className="form-group">
              <label>Proctor ID:</label>
              <input
                type="text"
                value={proctorId}
                onChange={(e) => setProctorId(e.target.value)}
                placeholder="Enter your proctor ID"
                required
              />
            </div>

            <div className="form-group">
              <label>Proctor Name:</label>
              <input
                type="text"
                value={proctorName}
                onChange={(e) => setProctorName(e.target.value)}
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
                placeholder="Enter room ID to monitor"
                required
              />
            </div>

            <button 
              onClick={handleJoinRoom}
              className="join-btn"
              disabled={connectionStatus !== 'connected'}
            >
              Join as Proctor
            </button>
          </div>
        </div>
      )}

      {isJoined && (
        <div className="dashboard-container">
          <div className="dashboard-header">
            <h2>Proctor Dashboard - MediaMTX Viewer</h2>
            <div className="proctor-info">
              <span>Proctor: {proctorName}</span>
              <span>Room: {roomId}</span>
              <span>Students: {students.length}</span>
              <span>Active Streams: {availableStreams.length}</span>
            </div>
          </div>

          <div className="main-content">
            {/* MediaMTX Web Interface Link */}
            <div className="mediamtx-interface">
              <h3>📺 MediaMTX Web Interface</h3>
              <p>
                <strong>Main Interface:</strong> 
                <a href="http://localhost:8888" target="_blank" rel="noopener noreferrer">
                  http://localhost:8888
                </a>
              </p>
              <p>All student streams will be available here automatically!</p>
            </div>

            {/* Available Streams */}
            <div className="streams-section">
              <h3>🎥 Live Student Streams ({availableStreams.length})</h3>
              
              {availableStreams.length === 0 ? (
                <div className="no-streams">
                  <p>No active streams. Students need to start their camera/screen sharing.</p>
                </div>
              ) : (
                <div className="streams-grid">
                  {availableStreams.map(stream => (
                    <div key={stream.streamName} className="stream-card">
                      <div className="stream-header">
                        <h4>{stream.studentId}</h4>
                        <span className="stream-type">{stream.streamType}</span>
                      </div>
                      
                      {/* Embedded MediaMTX stream viewer [web:115] */}
                      <div className="stream-viewer">
                        <iframe 
                          src={stream.viewUrl}
                          width="100%"
                          height="200"
                          frameBorder="0"
                          scrolling="no"
                          title={`${stream.studentId} ${stream.streamType}`}
                        />
                      </div>
                      
                      <div className="stream-info">
                        <p><strong>Stream:</strong> {stream.streamName}</p>
                        <p><strong>Started:</strong> {stream.timestamp.toLocaleTimeString()}</p>
                        <div className="stream-actions">
                          <a 
                            href={stream.viewUrl} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="view-btn"
                          >
                            🔗 Open in New Tab
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Students List */}
            <div className="students-section">
              <h3>👨‍🎓 Students in Room ({students.length})</h3>
              
              <div className="students-list">
                {students.map(student => (
                  <div key={student.id} className="student-item">
                    <span className="student-name">{student.name}</span>
                    <span className="student-id">ID: {student.id}</span>
                    <span className="student-status">{student.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProctorDashboard;
