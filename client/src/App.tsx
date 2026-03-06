import { BrowserRouter, Routes, Route } from "react-router-dom";
import Header from "./components/Header/Header";
import HomePage from "./components/HomePage/HomePage";
import MeetingDetail from "./components/MeetingDetail/MeetingDetail";
import "./App.css";

function App() {
  return (
    <BrowserRouter>
      <div className="App">
        <Header />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/meetings/:id" element={<MeetingDetail />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
