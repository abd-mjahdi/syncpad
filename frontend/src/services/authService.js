import api from "./api";

export const register = async (userData) => {
  return await api("/auth/register", {
    method: "POST",
    body: JSON.stringify(userData),
  });
};

export const login = async (credentials) => {
  return await api("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });
};