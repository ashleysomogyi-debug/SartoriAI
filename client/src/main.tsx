import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Handle Clerk unhandled promise rejections gracefully (stale session/network errors)
window.addEventListener("unhandledrejection", (event) => {
  const error = event.reason;
  // Suppress Clerk authentication errors that occur during session refresh
  if (error?.stack?.includes("clerk.accounts.dev") || 
      error?.stack?.includes("handleUnauthenticated") ||
      error?.stack?.includes("_baseFetch")) {
    event.preventDefault();
    console.debug("Clerk session refresh - user may need to sign in again");
  }
});

createRoot(document.getElementById("root")!).render(<App />);
