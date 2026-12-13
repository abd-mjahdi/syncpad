import * as authService from "../services/authService.js";

export const register = async (req, res) => {
  try {
    const result = await authService.register(req.body);

    return res.status(201).json(result);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Server error",
    });
  }
};

export const login = async (req, res) => {
  try {
    const result = await authService.login(req.body);

    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Server error",
    });
  }
};

export const updateMe = async (req, res) => {
  try {
    const result = await authService.updateUsername(
      req.user.userId,
      req.body.username
    );

    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Server error",
    });
  }
};