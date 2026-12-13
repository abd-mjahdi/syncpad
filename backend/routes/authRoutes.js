import express from "express";
import { login, register, updateMe } from "../controllers/authController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.patch("/me", authMiddleware, updateMe);

export default router;