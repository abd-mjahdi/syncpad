
import { io } from "socket.io-client";
import { getSocketUrl } from "../services/apiBase";

const socket = io(getSocketUrl(), {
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



