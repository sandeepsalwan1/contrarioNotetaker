import { useNavigate } from "react-router-dom";
import "./Header.css";

const Header = () => {
  const navigate = useNavigate();

  return (
    <div className="Header" onClick={() => navigate("/")} style={{ cursor: "pointer" }}>
      <h1 className="Header--heading">Contrario Notetaker</h1>
      <p className="Header--subheading">
        AI-powered interview notetaker for recruiters
      </p>
    </div>
  );
};

export default Header;
