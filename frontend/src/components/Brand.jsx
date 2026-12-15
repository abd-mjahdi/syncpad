import { Link } from "react-router-dom";
import logo from "../assets/logo.png";
import "./Brand.css";

function Brand({ to = "/", size = "md", className = "" }) {
  return (
    <Link
      to={to}
      className={`brand brand--${size}${className ? ` ${className}` : ""}`}
      aria-label="SyncPad"
    >
      <img
        src={logo}
        alt=""
        width="32"
        height="32"
        className="brand__mark"
        draggable="false"
      />
      <span className="brand__word">SyncPad</span>
    </Link>
  );
}

export default Brand;
