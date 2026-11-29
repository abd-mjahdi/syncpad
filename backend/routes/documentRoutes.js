import express from "express";
import {
  createDocument,
  getUserDocuments,
  getDocumentById,
  updateDocument,
  deleteDocument,
} from "../controllers/documentController.js";
import authenticate from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", authenticate, getUserDocuments);
router.get("/:id", authenticate, getDocumentById);
router.post("/", authenticate, createDocument);
router.put("/:id", authenticate, updateDocument);
router.patch("/:id", authenticate, updateDocument);
router.delete("/:id", authenticate, deleteDocument);

export default router;