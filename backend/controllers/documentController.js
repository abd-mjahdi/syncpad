import * as documentService from "../services/documentService.js";
import * as documentExportService from "../services/documentExportService.js";
import * as documentImportService from "../services/documentImportService.js";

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

export const importDocument = async (req, res) => {
  try {
    const imported = await documentImportService.importDocumentFromFile({
      file: req.file,
    });

    return res.status(200).json(imported);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not import document",
    });
  }
};

export const exportDocument = async (req, res) => {
  try {
    const { format, title, content } = req.body || {};
    const file = await documentExportService.exportDocumentFile({
      document: req.document,
      format,
      snapshot: { title, content },
    });

    res.setHeader("Content-Type", file.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${file.filename.replace(/"/g, "")}"`
    );
    res.setHeader("Content-Length", String(file.buffer.length));
    return res.status(200).send(file.buffer);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Could not export document",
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