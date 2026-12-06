import { createSPA } from "@askrjs/askr/boot";
import { pageRegistry } from "./application/routes.js";
import "./styles.css";

const registry = /^\/webmcp(?:\/|$)/.test(location.pathname)
  ? (await import("./application/webmcp-routes.js")).webMcpRegistry
  : pageRegistry;
await createSPA({ root: "#app", registry });
