
import { io } from "socket.io-client";

const SOCKET_URL = (import.meta.env.VITE_API_URL || "http://localhost:8080/api").replace(/\/api$/, "");

const socket = io(SOCKET_URL, {
  autoConnect: false,
  auth: (callback) => {
    let username = "";
    try {
      username = JSON.parse(localStorage.getItem("user") || "null")?.username || "";
    } catch {
      // ignore invalid stored user
    }
    callback({
      token: localStorage.getItem("token"),
      username,
    });
  },
});

export default socket;



