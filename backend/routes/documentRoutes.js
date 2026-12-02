import express from "express";
import {
  createDocument,
  getUserDocuments,
  getDocumentById,
  updateDocument,
  deleteDocument,
  enableSharing,
  revokeSharing,
} from "../controllers/documentController.js";
import authenticate from "../middleware/authMiddleware.js";
import authorizeDocument from "../middleware/documentAuthz.js";

const router = express.Router();

router.get("/", authenticate, getUserDocuments);

router.get("/:id", authenticate, authorizeDocument, getDocumentById);

router.post("/", authenticate, createDocument);

router.put("/:id", authenticate, authorizeDocument, updateDocument);
router.patch("/:id", authenticate, authorizeDocument, updateDocument);

router.delete("/:id", authenticate, authorizeDocument, deleteDocument);

router.post("/:id/share", authenticate, authorizeDocument, enableSharing);
router.delete("/:id/share", authenticate, authorizeDocument, revokeSharing);


export default router;