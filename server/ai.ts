import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { HoaDatabase } from './store.js';
import { computeKpis } from './store.js';
import type { UserRole } from '../src/types/hoa.js';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export async function generateTenantAiResponse(params: {
  db: HoaDatabase;
  role: UserRole;
  homeownerId?: string;
  question: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel.'
    );
  }

  const { db, role, homeownerId, question, history = [] } = params;
  const kpis = computeKpis(db);

  const recentAnnouncements = db.announcements
    .slice(0, 4)
    .map((a) => `- [${a.publishedAt}] ${a.title}: ${a.summary}`)
    .join('\n');

  const docsSummary = db.documents
    .map((d) => `- ${d.title} (${d.category}): ${d.description}`)
    .join('\n');

  let roleContext = '';
  if (role === 'admin') {
    const delinquent = db.homeowners
      .filter((h) => h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance > 0)
      .map(
        (h) =>
          `- ${h.name} (${h.lot}, ${h.block}): Dues ₱${h.monthlyDuesBalance}, Other ₱${h.otherCollectionsBalance}, Bonds ₱${h.bondsBalance}`
      )
      .join('\n');

    const openTickets = db.tickets
      .filter((t) => t.status === 'Open' || t.status === 'In Progress')
      .map((t) => `- ${t.id} [${t.priority} / ${t.status}] ${t.title} (${t.unitLabel})`)
      .join('\n');

    roleContext = `You are acting as the **Admin AI Assistant** for ${db.tenant.hoaName}.
Current Live HOA Metrics:
- Collections This Month: ${db.tenant.currencySymbol}${kpis.collectionsThisMonth.toLocaleString()}
- Total Outstanding Balances: ${db.tenant.currencySymbol}${kpis.outstandingDues.toLocaleString()}
- Active Homeowners: ${kpis.activeHomeowners} (${kpis.paidHomeownersCount} Paid / ${kpis.withBalanceCount} With Balance, ${kpis.collectionRate}% Collection Rate)
- Monthly Dues Rate: ${db.tenant.currencySymbol}${db.tenant.monthlyDuesAmount.toLocaleString()}

Homeowners With Balances:
${delinquent || 'None'}

Active Service Requests:
${openTickets || 'None'}

Workforce On Duty: ${db.workforce.filter((w) => w.attendanceStatus === 'On Duty').length} of ${db.workforce.length} staff members.`;
  } else {
    const resident = db.homeowners.find((h) => h.id === homeownerId) ?? db.homeowners[0];
    const residentTickets = db.tickets
      .filter((t) => t.homeownerId === resident.id)
      .map((t) => `- ${t.id} [${t.status}] ${t.title}`)
      .join('\n');

    roleContext = `You are acting as the **Homeowner AI Assistant** for ${db.tenant.hoaName} (${db.tenant.subdivisionName}).
Resident Profile:
- Name: ${resident.name}
- Unit: ${resident.lot}, ${resident.block}
- Monthly Dues Balance: ${db.tenant.currencySymbol}${resident.monthlyDuesBalance.toLocaleString()}
- Other Collections Balance: ${db.tenant.currencySymbol}${resident.otherCollectionsBalance.toLocaleString()}
- Construction / Security Bonds: ${db.tenant.currencySymbol}${resident.bondsBalance.toLocaleString()}
- Last Paid Period: ${resident.lastPaidPeriod}
- Accepted Online Payment Channels: GCash (${db.tenant.gcashMerchantNumber}), Maya (${db.tenant.mayaMerchantNumber}), QR PH (${db.tenant.qrPhMerchantId})

Resident's Service Tickets:
${residentTickets || 'No open service tickets.'}`;
  }

  const systemInstruction = `${roleContext}

Community Announcements:
${recentAnnouncements}

Available HOA Documents:
${docsSummary}

Office Contact: ${db.tenant.officeAddress} · ${db.tenant.contactPhone} · ${db.tenant.contactEmail}

Instructions:
- Give concise, helpful, tenant-aware answers grounded strictly in the HOA records above.
- Format Philippine Peso amounts with ${db.tenant.currencySymbol} and clear numbers.
- Do not invent financial transactions, bylaws, or balances not present in the context.`;

  const conversationText = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');

  const prompt = conversationText ? `${conversationText}\nUser: ${question}` : question;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return response.text?.trim() || 'I could not generate a response right now. Please try again.';
}
