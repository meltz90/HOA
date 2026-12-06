import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

const SYSTEM_PROMPT =
  'You are a helpful HOA management assistant for a Philippine homeowners association. ' +
  'Answer concisely and practically about dues, billing, service requests, community policies, ' +
  'facilities, and meetings. If you are unsure, tell the user to contact the admin office.';

router.post(
  '/chat',
  requirePermission('ai.view'),
  asyncHandler(async (req, res) => {
    const message = String(req.body?.message ?? '').trim();
    if (!message) {
      return res.status(400).json({ message: 'Enter a message to ask the assistant' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.json({
        reply:
          "The AI assistant isn't connected yet. Add GEMINI_API_KEY to server/.env and restart " +
          'the API to enable live answers. In the meantime you can use the Dashboard, Billing, ' +
          'Service Requests, and Announcements modules to manage the community.',
        configured: false,
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: message }] }],
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        }),
      },
    );

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      return res
        .status(502)
        .json({ message: `AI provider error (${response.status})`, detail });
    }

    const data: any = await response.json();
    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((part: any) => part.text)
        .filter(Boolean)
        .join('\n') ?? 'The AI provider did not return a response.';

    return res.json({ reply, configured: true });
  }),
);

export default router;
