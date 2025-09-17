// src/App.js
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import StudentDashboard from './components/StudentDashboard';
import ProctorDashboard from './components/ProctorDashboard';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <nav className="navbar">
          <div className="nav-brand">
            <h1>MediaMTX Proctoring System</h1>
          </div>
          <div className="nav-links">
            <Link to="/student" className="nav-link">Student</Link>
            <Link to="/proctor" className="nav-link">Proctor</Link>
          </div>
        </nav>

        <main className="main-content">
          <Routes>
            <Route path="/" element={
              <div className="home-page">
                <h2>Welcome to MediaMTX Proctoring System</h2>
                <div className="role-selection">
                  <Link to="/student" className="role-card">
                    <h3>Student</h3>
                    <p>Join exam room and start streaming</p>
                  </Link>
                  <Link to="/proctor" className="role-card">
                    <h3>Proctor</h3>
                    <p>Monitor multiple students</p>
                  </Link>
                </div>
              </div>
            } />
            <Route path="/student" element={<StudentDashboard />} />
            <Route path="/proctor" element={<ProctorDashboard />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
