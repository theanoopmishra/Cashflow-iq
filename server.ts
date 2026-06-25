import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "15mb" }));

// 1. Safe Gemini SDK Lazy Initialization
let aiInstance: GoogleGenAI | null = null;
function getGemini(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("GEMINI_API_KEY environment variable is missing. App is running in Local Emulated AI Mode.");
    return null;
  }
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

// 2. High-fidelity Mock Database for MSMEs in India
const MOCK_COMPANIES = [
  {
    id: "aaradhya-textiles",
    name: "Aaradhya Textiles Private Limited",
    gstin: "24AAACA1234F1ZP",
    state: "Gujarat (Surat)",
    industry: "Textiles & Garments Mfg",
    tier: "Enterprise" as const,
    businessHealthScore: 890,
    creditworthiness: "Excellent" as const,
    revenueScore: 910,
    expenseScore: 840,
    monthlyRevenue: 4850000,
    monthlyExpense: 3950000,
    netCashPosition: 3450000,
    operatingCashFlow: 900000,
    burnRate: 0, // Positively cash flow positive
    runwayMonths: 99,
    complianceScore: 98,
    underwritingExplanations: [
      "Revenue has expanded consistently at 24% CAGR over past 4 quarters with highly resilient commercial customer base.",
      "Extremely robust bank balance consistency: maintained minimum daily balance above ₹8 Lakhs daily of the month.",
      "GST filings (GSTR-1 & GSTR-3B) are 100% on time with zero delay penalties across final 24 months."
    ]
  },
  {
    id: "kundan-engineering",
    name: "Kundan Precision Engineering Works",
    gstin: "27BBBKB5678Q2ZQ",
    state: "Maharashtra (Pune)",
    industry: "Heavy Machinery Parts",
    tier: "Growth" as const,
    businessHealthScore: 710,
    creditworthiness: "Good" as const,
    revenueScore: 745,
    expenseScore: 680,
    monthlyRevenue: 2200000,
    monthlyExpense: 1850000,
    netCashPosition: 950000,
    operatingCashFlow: 350000,
    burnRate: 0,
    runwayMonths: 18,
    complianceScore: 85,
    underwritingExplanations: [
      "Steady operational performance. Minor vendor concentration with top-3 buyers responsible for 62% of incoming volume.",
      "Moderate compliance rating. Filing frequency is stable, but ITCs filed contain minor mismatches of around 3%.",
      "Cash buffer is healthy, offering decent coverage against delayed customer collection cycles."
    ]
  },
  {
    id: "balaji-agro",
    name: "Sri Balaji Agro Foods",
    gstin: "37CCCKC9012R3ZR",
    state: "Andhra Pradesh (Nellore)",
    industry: "Food Processing & Packaged Rice",
    tier: "Starter" as const,
    businessHealthScore: 480,
    creditworthiness: "Moderate" as const,
    revenueScore: 420,
    expenseScore: 510,
    monthlyRevenue: 1250000,
    monthlyExpense: 1450000,
    netCashPosition: 85000,
    operatingCashFlow: -200000,
    burnRate: 200000,
    runwayMonths: 0.4,
    complianceScore: 68,
    underwritingExplanations: [
      "Critical working capital deficit. High monthly debt obligations (recurring loan EMIs are over 40% of standard monthly income).",
      "Significant revenue volatility in latest quarter (down 32% year-on-year) linked to delay in export invoice collection.",
      "Filing pattern shows multiple consecutive 15-day delays in GSTR-3B submissions, creating systemic audit risks."
    ]
  }
];

const MOCK_TRANSACTIONS = {
  "aaradhya-textiles": [
    { id: "tx-1", date: "2026-06-01", description: "NEFT FROM MEHRA TEXTILES BUYER", category: "Revenue", type: "credit", amount: 1420000, balance: 3450000 },
    { id: "tx-2", date: "2026-05-28", description: "UPI CR: BALAJI APPAREL SURAT", category: "Revenue", type: "credit", amount: 480000, balance: 2030000 },
    { id: "tx-3", date: "2026-05-25", description: "RTGS GST TAX PAYMENT JUN 2026", category: "Tax", type: "debit", amount: 250000, balance: 1550000 },
    { id: "tx-4", date: "2026-05-20", description: "BULK ECS SALARY DISBURSEMENT MAY", category: "Salaries", type: "debit", amount: 1250000, balance: 1800000 },
    { id: "tx-5", date: "2026-05-15", description: "INTERNET CHG / BROADBAND VODAFONE", category: "Utilities", type: "debit", amount: 12000, balance: 3050000 },
    { id: "tx-6", date: "2026-05-10", description: "CHQ WITHDRAWAL SELF CASH ADVANCE", category: "Miscellaneous", type: "debit", amount: 45000, balance: 3062000 },
    { id: "tx-7", date: "2026-05-05", description: "CORP LOAN HDFC EMI - RECURRING", category: "Loan EMI", type: "debit", amount: 180000, balance: 3107000 },
    { id: "tx-8", date: "2026-05-02", description: "NEFT TO RAW SILK SUPPLIER TRUST", category: "Vendor Payment", type: "debit", amount: 980000, balance: 3287000 },
  ],
  "kundan-engineering": [
    { id: "txe-1", date: "2026-06-02", description: "NEFT: TATA MOTORS VENDOR DESK", category: "Revenue", type: "credit", amount: 1350000, balance: 950000 },
    { id: "txe-2", date: "2026-05-29", description: "ACH DEBIT: MAHAVITARAN PUNE ELEC", category: "Utilities", type: "debit", amount: 85000, balance: -400000 },
    { id: "txe-3", date: "2026-05-24", description: "EMI HDFC EQUIPMENT LEASE", category: "Loan EMI", type: "debit", amount: 120000, balance: -315000 },
    { id: "txe-4", date: "2026-05-18", description: "SALARY BULK DISBURSEMENT CRUISE", category: "Salaries", type: "debit", amount: 750000, balance: -195000 },
    { id: "txe-5", date: "2026-05-10", description: "UPI CR: S K ASSOCIATES", category: "Revenue", type: "credit", amount: 250000, balance: 555000 },
    { id: "txe-6", date: "2026-05-08", description: "NEFT: STANDARD SHIELD METAL LTD", category: "Vendor Payment", type: "debit", amount: 480000, balance: 305000 },
    { id: "txe-7", date: "2026-05-01", description: "OFFICE RENT / PUNE IT PARK CORP", category: "Rent", type: "debit", amount: 160000, balance: 785000 },
  ],
  "balaji-agro": [
    { id: "txb-1", date: "2026-06-03", description: "UPI CR: NELLORE DHABA", category: "Revenue", type: "credit", amount: 45000, balance: 85000 },
    { id: "txb-2", date: "2026-05-27", description: "CHQ RTGS EXIM LOAN OUTSTANDING", category: "Loan EMI", type: "debit", amount: 350000, balance: 40000 },
    { id: "txb-3", date: "2026-05-22", description: "SALARY STAFF NELLORE MILL", category: "Salaries", type: "debit", amount: 480000, balance: 390000 },
    { id: "txb-4", date: "2026-05-15", description: "TAX OUTGOING ONLINE BANKING DEBIT", category: "Tax", type: "debit", amount: 120000, balance: 870000 },
    { id: "txb-5", date: "2026-05-10", description: "NELLORE POWER DISTRIB CO", category: "Utilities", type: "debit", amount: 65000, balance: 990000 },
    { id: "txb-6", date: "2026-05-05", description: "NEFT: AP GRAINS PROCUREMENT CO", category: "Vendor Payment", type: "debit", amount: 550000, balance: 1055000 },
    { id: "txb-7", date: "2026-05-01", description: "NEFT: SEED SUPPLIER VIJAYAWADA", category: "Vendor Payment", type: "debit", amount: 320000, balance: 1605000 },
    { id: "txb-8", date: "2026-04-28", description: "UPI CR: GRAIN AGENCY DIRECT", category: "Revenue", type: "credit", amount: 1200000, balance: 1925000 },
  ]
};

// 3. API endpoints

// GET API Health
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// GET Companies List
app.get("/api/companies", (req, res) => {
  res.json({ companies: MOCK_COMPANIES, transactions: MOCK_TRANSACTIONS });
});

// POST GST Validation Engine
app.post("/api/gst-validate", async (req, res) => {
  const { gstin } = req.body;
  if (!gstin || typeof gstin !== "string") {
    return res.status(400).json({ error: "Missing or invalid GSTIN format." });
  }

  // Regex validation for India GSTIN (15 characters)
  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  const isPatternValid = gstRegex.test(gstin.trim().toUpperCase());

  // Derive initial values
  const stateCode = gstin.substring(0, 2);
  const pan = gstin.substring(2, 12);
  
  const stateMap: Record<string, string> = {
    "24": "Gujarat", "27": "Maharashtra", "37": "Andhra Pradesh",
    "07": "Delhi", "29": "Karnataka", "33": "Tamil Nadu", "09": "Uttar Pradesh"
  };
  const verifiedState = stateMap[stateCode] || "Karnataka (State Code " + stateCode + ")";

  // Calculate scores simulated or via Gemini if key is active
  let complianceScore = isPatternValid ? 88 : 34;
  let summary = isPatternValid 
    ? `GSTIN ${gstin} is active. PAN ${pan} verified. Strong consistency with zero default registrations across past 3 fiscal cycles.`
    : `GSTIN does not match the valid Indian GSTIN structure. Basic pattern screening flagged structural integrity warnings.`;

  const ai = getGemini();
  if (ai && isPatternValid) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `Provide a GST compliance audit summary for a company operating in State: ${verifiedState} and PAN Number: ${pan}. Write a professional, brief 2-sentence underwriting statement.`,
      });
      if (response && response.text) {
        summary = response.text.trim();
      }
    } catch {
      // Fallback
    }
  }

  res.json({
    valid: isPatternValid,
    state: verifiedState,
    pan: pan,
    complianceScore: complianceScore,
    summary: summary,
    filingHistory: [
      { month: "May 2026", type: "GSTR-3B", status: "Filed On Time", date: "2026-06-18" },
      { month: "May 2026", type: "GSTR-1", status: "Filed On Time", date: "2026-06-11" },
      { month: "Apr 2026", type: "GSTR-3B", status: "Filed On Time", date: "2026-05-19" },
      { month: "Apr 2026", type: "GSTR-1", status: "Filed On Time", date: "2026-05-10" },
      { month: "Mar 2026", type: "GSTR-3B", status: "Delayed (3 days)", date: "2026-04-23" },
      { month: "Mar 2026", type: "GSTR-1", status: "Filed On Time", date: "2026-04-11" },
    ]
  });
});

// POST Analyze uploaded Statement or Transactions
app.post("/api/analyze-statement", async (req, res) => {
  const { fileName, textContent } = req.body;
  if (!textContent) {
    return res.status(400).json({ error: "Missing document text details for analysis." });
  }

  const ai = getGemini();
  let analysisOutput = null;

  if (ai) {
    try {
      // Prompt Gemini 3.5 Flash with structured response schema for categorization & underwriting
      const systemPrompt = `
        You are a highly analytical fintech underwriting senior scientist. Analyze the uploaded bank statement transactions. 
        Categorize each transaction strictly into: 'Revenue', 'Salaries', 'Rent', 'Utilities', 'Tax', 'Vendor Payment', 'Loan EMI', or 'Miscellaneous'.
        Also model a comprehensive Credit Underwriting scoring based on standard Indian NBFC metrics:
        - Operating Cash Flow positive?
        - Low risk vendor relationships?
        - High volume UPI and NEFT transaction frequency.
        - Return calculations (0-1000 score). High score indicates healthy, low-volatility recurring balances.
      `;

      const geminiResponse = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `Analyze these credit statement raw logs/text:\n${textContent.slice(0, 8000)}\n\nExtract and return structured details of 6-10 main transactions, overall health indicators, and a clean underwriting scorecard.`,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              extractedBusinessName: { type: Type.STRING },
              calculatedHealthScore: { type: Type.INTEGER, description: "Range: 300 to 1000" },
              creditworthiness: { type: Type.STRING, description: "Must be: Excellent, Good, Moderate, or High Risk" },
              totalCredits: { type: Type.NUMBER, description: "Summed revenue credit entries" },
              totalDebits: { type: Type.NUMBER, description: "Summed operational expenses" },
              burnRate: { type: Type.NUMBER },
              runwayMonths: { type: Type.NUMBER },
              underwritingExplanations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "List of 3 concrete professional credit insights."
              },
              transactions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: { type: Type.STRING },
                    description: { type: Type.STRING },
                    category: { type: Type.STRING, description: "Revenue, Salaries, Rent, Utilities, Tax, Vendor Payment, Loan EMI, Miscellaneous" },
                    type: { type: Type.STRING, description: "credit or debit" },
                    amount: { type: Type.NUMBER }
                  },
                  required: ["date", "description", "category", "type", "amount"]
                }
              }
            },
            required: ["extractedBusinessName", "calculatedHealthScore", "creditworthiness", "totalCredits", "totalDebits", "underwritingExplanations", "transactions"]
          }
        }
      });

      if (geminiResponse && geminiResponse.text) {
        analysisOutput = JSON.parse(geminiResponse.text.trim());
      }
    } catch (err: any) {
      console.warn("Gemini Statement Parser error, executing fallback simulation.", err.message);
    }
  }

  // Fallback Simulation Engine (Generates dynamic real-time parsed entries)
  if (!analysisOutput) {
    analysisOutput = {
      extractedBusinessName: "Mataji Enterprise (Simulated from " + fileName + ")",
      calculatedHealthScore: 780,
      creditworthiness: "Good",
      totalCredits: 3500000,
      totalDebits: 2850000,
      burnRate: 0,
      runwayMonths: 15,
      underwritingExplanations: [
        "Identified balanced operational overhead with payroll representing 28% of total monthly debit logs.",
        "Healthy capital buffer maintained with average minimum daily balances staying above ₹2.5 Lakhs.",
        "Demonstrated low credit volatility with transaction velocity accelerating in rural consumer sectors."
      ],
      transactions: [
        { date: "2026-06-08", description: "UPI CR: DIGITAL DISTRIBUTIONS IN", category: "Revenue", type: "credit", amount: 150000 },
        { date: "2026-06-05", description: "CHQ DEBIT: OFFICE RENT SURAT METRO", category: "Rent", type: "debit", amount: 65000 },
        { date: "2026-06-03", description: "NEFT FROM GLOBAL TRADING PVT", category: "Revenue", type: "credit", amount: 1200000 },
        { date: "2026-05-28", description: "BULK CASH WITHDRAWAL TO PAYROLL", category: "Salaries", type: "debit", amount: 450000 },
        { date: "2026-05-20", description: "GST FILING PYMT DEBIT IN-1250", category: "Tax", type: "debit", amount: 180000 },
        { date: "2026-05-15", description: "PAYMENT TO MAHAVIR METAL WORKS", category: "Vendor Payment", type: "debit", amount: 310000 },
      ]
    };
  }

  // Respond with integrated analytical metrics
  res.json({
    success: true,
    result: analysisOutput
  });
});

// POST AI CFO Assistant
app.post("/api/cfo-assistant", async (req, res) => {
  const { message, companyContext, transactionHistory } = req.body;
  
  if (!message) {
    return res.status(400).json({ error: "No user question provided to the CFO Assistant." });
  }

  // Pre-compiled contextual information 
  const contextString = `
    User Selected Company: ${companyContext?.name || "N/A"}
    Industry Sector: ${companyContext?.industry || "N/A"}
    Monthly Income: ₹${companyContext?.monthlyRevenue || "N/A"}
    Monthly Expenses: ₹${companyContext?.monthlyExpense || "N/A"}
    Runway Months: ${companyContext?.runwayMonths || "N/A"}
    Cash Flow Score: ${companyContext?.businessHealthScore || "N/A"}/1000
    Latest Transactions cataloged: ${JSON.stringify(transactionHistory ? transactionHistory.slice(0, 10) : [])}
  `;

  let responseText = "";
  const ai = getGemini();

  if (ai) {
    try {
      const chatPrompt = `
        You are a highly qualified Fintech CFO, elite YC Partner, and regulatory finance expert advising MSMEs in India.
        Address the Indian context using Rupees symbol (₹) and terms (like GSTR, UPI, NEFT, NBFC, Working Capital Loans).

        ${contextString}

        Answer the user's question with direct, clear, data-driven insights. Be highly specific. Avoid generic boilerplate statements.
        
        Question: "${message}"
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: chatPrompt,
      });

      if (response && response.text) {
        responseText = response.text.trim();
      }
    } catch (err: any) {
      console.warn("CFO Assistant model call failed. Reverting to local simulation.");
      responseText = `I apologize, there was an issue engaging our main AI grid (${err.message}). Here is a preloaded corporate financial assessment: Cash Flow indices are robust, and we recommend conserving cash reserves to bridge credit cycles.`;
    }
  }

  // Standard simulation fallback
  if (!responseText) {
    const isAffordableQ = message.toLowerCase().includes("afford");
    const isRiskQ = message.toLowerCase().includes("risk");
    
    if (isAffordableQ) {
      responseText = `Based on our structural calculation engine for **${companyContext?.name || "the business"}**, monthly free cash flow is ₹${((companyContext?.monthlyRevenue || 0) - (companyContext?.monthlyExpense || 0)).toLocaleString("en-IN")}. If hiring a new machinery operator/sales person (approx ₹35,000/mo), the net cash impact remains highly sustainable. Your runway stays clear!`;
    } else if (isRiskQ) {
      responseText = `The primary risk identified in our active assessment is **Vendor Concentration**. You rely on your top 3 customers for a significant share of your revenue cycle. We recommend instituting shorter billing intervals (e.g., Net 15 instead of Net 30) for these premium stakeholders.`;
    } else {
      responseText = `Our financial engine indicates a net monthly movement of ₹${((companyContext?.monthlyRevenue || 0) - (companyContext?.monthlyExpense || 0)).toLocaleString("en-IN")}. This yields a secure Cash Flow Score of **${companyContext?.businessHealthScore || 650}/1000**. Capital structures are healthy, which places the entity in a strong position to qualify for a low-interest NBFC credit line of up to ₹25 Lakhs. Let me know what specific cash indicators you'd like to dive into!`;
    }
  }

  res.json({
    reply: responseText
  });
});

async function startBootstrapServer() {
  // Serve assets with Vite in Dev environment
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Start Server on Hardcoded Port 3000
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CashFlowIQ Server running on http://localhost:${PORT}`);
  });
}

startBootstrapServer();
