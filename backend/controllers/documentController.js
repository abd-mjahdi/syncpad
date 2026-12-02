import * as documentService from "../services/documentService.js";

export const createDocument = async (req, res) => {
  try {
    const { title } = req.body;

    const document = await documentService.createDocument(
      req.user.userId,
      title
    );

    return res.status(201).json(document);
  } catch (error) {
    return res.status(500).json({
      message: "Could not create document",
    });
  }
};

export const getUserDocuments = async (req, res) => {
  try {
    const documents = await documentService.getUserDocuments(
      req.user.userId
    );

    return res.status(200).json(documents);
  } catch (error) {
    return res.status(500).json({
      message: "Could not retrieve documents",
    });
  }
};

export const getDocumentById = (req, res) => {
  return res.status(200).json(req.document);
};

export const updateDocument = async (req, res) => {
  try {
    const { title, content } = req.body || {};

    const document = await documentService.updateDocument(
      req.document,
      req.documentPermission,
      { title, content }
    );

    return res.status(200).json(document);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not update document",
    });
  }
};

export const deleteDocument = async (req, res) => {
  try {
    await documentService.deleteDocument(
      req.document,
      req.documentPermission
    );

    return res.status(200).json({
      message: "Document deleted",
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not delete document",
    });
  }
};

export const enableSharing = async (req, res) => {
  try {
    const result = await documentService.enableDocumentSharing(
      req.document,
      req.documentPermission
    );

    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not enable document sharing",
    });
  }
};

export const revokeSharing = async (req, res) => {
  try {
    const result = await documentService.revokeDocumentSharing(
      req.document,
      req.documentPermission
    );

    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not revoke document sharing",
    });
  }
};