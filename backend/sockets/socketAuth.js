import { verifyToken } from "../utils/jwt.js";

const socketAuth = (io) => {
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = verifyToken(token);
      socket.userId = decoded.userId;
      socket.username = socket.handshake.auth?.username || "User";

      next();
    } catch (error) {
      next(new Error("Invalid or expired token"));
    }
  });
};

export default socketAuth;