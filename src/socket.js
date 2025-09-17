// src/socket.js
import { io } from 'socket.io-client';

const URL = process.env.NODE_ENV === 'production' 
  ? 'https://your-backend-url.com' 
  : 'http://localhost:3001';

export const socket = io(URL, {
  autoConnect: false
});

// Connection management functions
export const connectSocket = () => {
  socket.connect();
};

export const disconnectSocket = () => {
  socket.disconnect();
};

// Event emitters
export const joinAsStudent = (studentData) => {
  socket.emit('join-as-student', studentData);
};

export const joinAsProctor = (proctorData) => {
  socket.emit('join-as-proctor', proctorData);
};

export const sendOffer = (offerData) => {
  socket.emit('student-offer', offerData);
};

export const sendAnswer = (answerData) => {
  socket.emit('proctor-answer', answerData);
};

export const sendICECandidate = (candidateData) => {
  socket.emit('ice-candidate', candidateData);
};

export default socket;
