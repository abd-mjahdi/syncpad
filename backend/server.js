import express from "express";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import cors from "cors";

dotenv.config();

const app = express();

await connectDB();
app.use(cors({
  origin: "http://localhost:3000",
}));
app.use(express.json());
app.use("/api/documents", documentRoutes);
app.use("/api/auth", authRoutes);

app.listen(8080, "0.0.0.0", () => {
    console.log(`Server running on port 3000`);
});