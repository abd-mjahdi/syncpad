import multer from "multer";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 1,
  },
});

export const uploadDocx = (req, res, next) => {
  upload.single("file")(req, res, (error) => {
    if (!error) return next();

    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        message: "Word file must be 8 MB or smaller",
      });
    }

    return res.status(400).json({
      message: error.message || "Could not upload Word file",
    });
  });
};
