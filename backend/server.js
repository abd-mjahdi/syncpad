import express from "express";
import http from "http";
import { Server } from "socket.io";
import dotenv from "dotenv";
import cors from "cors";

import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";

import socketAuth from "./sockets/socketAuth.js";
import registerDocumentHandlers from "./sockets/documentSocket.js";

dotenv.config();

const app = express();
const server = http.createServer(app);

app.use(cors({
  origin: "http://localhost:3000",
}));

app.use(express.json());

app.use("/api/documents", documentRoutes);
app.use("/api/auth", authRoutes);

const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"],
  },
});

socketAuth(io);

io.on("connection", (socket) => {
  registerDocumentHandlers(io, socket);
});

await connectDB();

server.listen(8080, "0.0.0.0", () => {
  console.log("Server running on port 8080");
});