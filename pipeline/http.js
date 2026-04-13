import axios from "axios";

export const ollamaClient = axios.create({
  baseURL: "http://localhost:11434",
  timeout: 120000
});
