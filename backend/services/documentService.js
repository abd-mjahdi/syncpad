import Document from "../models/Document.js";
import { replaceDocumentContent } from "../collab/session.js";
import { generateSharingToken, hashSharingToken } from "../utils/sharingToken.js";
import { EMPTY_TIPTAP_DOC } from "../utils/tiptapContent.js";

export const createDocument = async (userId, title) => {
  const document = await Document.create({
    title: title || undefined,
    content: structuredClone(EMPTY_TIPTAP_DOC),
    owner: userId,
  });

  return document;
};

export const getUserDocuments = async (userId) => {
  const documents = await Document.find({ owner: userId })
    .sort({ updatedAt: -1 });

  return documents;
};

export const saveDocumentTitle = async (documentId, title) => {
  const next = String(title ?? "").trim().slice(0, 120) || "Untitled document";
  await Document.updateOne({ _id: documentId }, { $set: { title: next } });
  return next;
};

export const updateDocument = async (document, permission, updateData = {}) => {
  if (permission !== "owner" && permission !== "editor") {
    throw { status: 403, message: "You do not have permission to update this document" };
  }

  const { title, content } = updateData || {};

  if (content !== undefined) {
    await replaceDocumentContent(document._id.toString(), content);
  }
  if (title !== undefined) {
    await saveDocumentTitle(document._id, title);
  }

  return Document.findById(document._id);
};

export const deleteDocument = async (document, permission) => {
  if (permission !== "owner") {
    throw { status: 403, message: "Only the document owner can delete this document" };
  }

  await document.deleteOne();

  return document;
};

export const enableDocumentSharing = async (document, permission) => {
  if (permission !== "owner") {
    throw { status: 403, message: "Only the document owner can manage sharing settings" };
  }

  const rawToken = generateSharingToken();
  const tokenHash = hashSharingToken(rawToken);

  document.sharing = {
    enabled: true,
    tokenHash,
  };

  await document.save();

  const baseUrl = process.env.FRONTEND_URL || "http://localhost:3000";

  return {
    enabled: true,
    sharingToken: rawToken,
    shareLink: `${baseUrl}/documents/${document._id}?token=${rawToken}`,
  };
};

export const revokeDocumentSharing = async (document, permission) => {
  if (permission !== "owner") {
    throw { status: 403, message: "Only the document owner can manage sharing settings" };
  }

  document.sharing = {
    enabled: false,
    tokenHash: null,
  };

  await document.save();

  return {
    enabled: false,
    message: "Sharing revoked",
  };
};