import { Router } from "express";

import { env } from "../../config/env";
import { getDevMailboxMessages } from "./dev-mailbox.store";

const router = Router();
const loopbackAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

router.get("/", (req, res) => {
  const origin = req.get("origin");
  if (
    !env.devEmailCapture ||
    !loopbackAddresses.has(req.socket.remoteAddress ?? "") ||
    (origin && origin !== env.clientOrigin)
  ) {
    res.status(404).json({ success: false, message: "Not found." });
    return;
  }

  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.status(200).json({ success: true, data: getDevMailboxMessages() });
});

export default router;
