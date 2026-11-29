import User from "../models/User.js";
import bcrypt from "bcrypt";
import { generateToken } from "../utils/jwt.js";

export const register = async ({ username, email, password }) => {
  if (!username || !email || !password) {
    throw { status: 400, message: "All fields are required" };
  }

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw { status: 409, message: "Email already registered" };
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.create({
    username,
    email,
    passwordHash,
  });

  const token = generateToken(user._id);

  return {
    message: "Registration successful",
    token,
    user: {
      id: user._id,
      username: user.username,
      email: user.email,
    },
  };
};

export const login = async ({ email, password }) => {
  if (!email || !password) {
    throw { status: 400, message: "Email and password are required" };
  }

  const user = await User.findOne({ email });

  if (!user) {
    throw { status: 401, message: "Invalid email or password" };
  }

  const isPasswordValid = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!isPasswordValid) {
    throw { status: 401, message: "Invalid email or password" };
  }

  const token = generateToken(user._id);

  return {
    message: "Login successful",
    token,
    user: {
      id: user._id,
      username: user.username,
      email: user.email,
    },
  };
};