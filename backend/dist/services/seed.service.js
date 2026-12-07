"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDemoDataSeeded = ensureDemoDataSeeded;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const Alert_1 = require("../models/Alert");
const AuditLog_1 = require("../models/AuditLog");
const Expense_1 = require("../models/Expense");
const Group_1 = require("../models/Group");
const MonthlyDigest_1 = require("../models/MonthlyDigest");
const Notification_1 = require("../models/Notification");
const Settlement_1 = require("../models/Settlement");
const User_1 = require("../models/User");
const finance_service_1 = require("./finance.service");
async function ensureDemoDataSeeded() {
    const existingUsers = await User_1.User.countDocuments();
    if (existingUsers > 0)
        return;
    console.log("Seeding realistic BudgetLens demonstration dataset...");
    const passwordHash = await bcryptjs_1.default.hash("BudgetLens2026!", 10);
    const [nadia, karim, sara, youssef, lina] = await User_1.User.insertMany([
        {
            name: "Nadia Ouchchikh",
            email: "nadia@budgetlens.app",
            passwordHash,
            role: "admin",
            preferences: { currency: "MAD", notificationsEnabled: true, monthlyDigestEnabled: true, language: "en" },
        },
        {
            name: "Karim Bennani",
            email: "karim@budgetlens.app",
            passwordHash,
            role: "member",
            preferences: { currency: "MAD", notificationsEnabled: true, monthlyDigestEnabled: true, language: "en" },
        },
        {
            name: "Sara El Amrani",
            email: "sara@budgetlens.app",
            passwordHash,
            role: "member",
            preferences: { currency: "MAD", notificationsEnabled: true, monthlyDigestEnabled: true, language: "en" },
        },
        {
            name: "Youssef Tazi",
            email: "youssef@budgetlens.app",
            passwordHash,
            role: "member",
            preferences: { currency: "MAD", notificationsEnabled: true, monthlyDigestEnabled: true, language: "en" },
        },
        {
            name: "Lina Mansouri",
            email: "lina@budgetlens.app",
            passwordHash,
            role: "member",
            preferences: { currency: "MAD", notificationsEnabled: true, monthlyDigestEnabled: true, language: "en" },
        },
    ]);
    const [casaGroup, atlasGroup, familyGroup] = await Group_1.Group.insertMany([
        {
            name: "Casa Oasis Apartment",
            description: "Shared apartment rent, fiber internet, utilities, and weekly groceries in Casablanca.",
            type: "household",
            createdBy: nadia._id,
            members: [
                { user: nadia._id, role: "admin", joinedAt: new Date("2026-08-01") },
                { user: karim._id, role: "member", joinedAt: new Date("2026-08-01") },
                { user: sara._id, role: "member", joinedAt: new Date("2026-08-02") },
                { user: youssef._id, role: "member", joinedAt: new Date("2026-08-05") },
            ],
            defaultSplitRule: "equal",
            currency: "MAD",
            categories: [...Group_1.DEFAULT_GROUP_CATEGORIES],
            status: "active",
        },
        {
            name: "Marrakech Atlas Retreat",
            description: "Weekend villa rental, riad dining, car rental, and desert excursion.",
            type: "travel",
            createdBy: nadia._id,
            members: [
                { user: nadia._id, role: "admin", joinedAt: new Date("2026-10-15") },
                { user: karim._id, role: "member", joinedAt: new Date("2026-10-15") },
                { user: sara._id, role: "member", joinedAt: new Date("2026-10-16") },
                { user: lina._id, role: "member", joinedAt: new Date("2026-10-16") },
            ],
            defaultSplitRule: "equal",
            currency: "MAD",
            categories: [...Group_1.DEFAULT_GROUP_CATEGORIES],
            status: "active",
        },
        {
            name: "Ouchchikh Family Budget",
            description: "Monthly family groceries, weekend dinners, and shared household maintenance.",
            type: "family",
            createdBy: nadia._id,
            members: [
                { user: nadia._id, role: "admin", joinedAt: new Date("2026-07-01") },
                { user: lina._id, role: "member", joinedAt: new Date("2026-07-01") },
                { user: youssef._id, role: "member", joinedAt: new Date("2026-07-01") },
            ],
            defaultSplitRule: "percentage",
            currency: "MAD",
            categories: [...Group_1.DEFAULT_GROUP_CATEGORIES],
            status: "active",
        },
    ]);
    const now = new Date();
    const monthsAgo = (m, day) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, day, 14, 0, 0));
    const casaIds = [nadia._id.toString(), karim._id.toString(), sara._id.toString(), youssef._id.toString()];
    const atlasIds = [nadia._id.toString(), karim._id.toString(), sara._id.toString(), lina._id.toString()];
    const famIds = [nadia._id.toString(), lina._id.toString(), youssef._id.toString()];
    const rawExpenses = [
        { group: casaGroup._id, title: "December Apartment Rent", description: "Monthly rent transfer to landlord", amount: 6400, currency: "MAD", category: "Rent & Housing", paidBy: nadia._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(0, 1), notes: "Monthly lease for Maarif apartment", aiSuggested: false },
        { group: casaGroup._id, title: "Marjane Weekly Groceries", description: "Fresh produce, dairy, coffee, and cleaning supplies", amount: 680, currency: "MAD", category: "Groceries", paidBy: karim._id, splitMethod: "excluded", participantIds: [nadia._id.toString(), karim._id.toString(), youssef._id.toString()], excluded: [sara._id.toString()], expenseDate: monthsAgo(0, 3), notes: "680 MAD groceries for apartment dinner. Sara was absent this week.", aiSuggested: true },
        { group: casaGroup._id, title: "Lydec Electricity & Water Bill", description: "Monthly utilities statement", amount: 540, currency: "MAD", category: "Utilities", paidBy: sara._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(0, 4), notes: "Includes AC adjustment", aiSuggested: false },
        { group: casaGroup._id, title: "Emergency HVAC Compressor Repair", description: "Unplanned apartment air conditioning unit replacement", amount: 3850, currency: "MAD", category: "Utilities", paidBy: karim._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(0, 5), notes: "Urgent repair — verify landlord reimbursement share", aiSuggested: false },
        { group: atlasGroup._id, title: "Boutique Riad 2-Night Stay", description: "4-bedroom riad booking near Palmeraie", amount: 4200, currency: "MAD", category: "Travel", paidBy: nadia._id, splitMethod: "equal", participantIds: atlasIds, excluded: [], expenseDate: monthsAgo(0, 2), notes: "Includes breakfast for all 4 travelers", aiSuggested: false },
        { group: atlasGroup._id, title: "Agafay Sunset Dinner", description: "Group dinner & transfers", amount: 1120, currency: "MAD", category: "Dining", paidBy: lina._id, splitMethod: "equal", participantIds: atlasIds, excluded: [], expenseDate: monthsAgo(0, 4), notes: "Shared desert camp dinner", aiSuggested: false },
        { group: familyGroup._id, title: "Family Sunday Brunch & Market", description: "Organic fruit, pastries, and family meal", amount: 900, currency: "MAD", category: "Groceries", paidBy: nadia._id, splitMethod: "percentage", participantIds: famIds, excluded: [], rawShares: [{ userId: nadia._id.toString(), percentage: 50 }, { userId: lina._id.toString(), percentage: 25 }, { userId: youssef._id.toString(), percentage: 25 }], expenseDate: monthsAgo(0, 3), notes: "50/25/25 family split rule", aiSuggested: false },
        { group: casaGroup._id, title: "November Apartment Rent", description: "Monthly rent transfer", amount: 6400, currency: "MAD", category: "Rent & Housing", paidBy: nadia._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(1, 2), notes: "November lease", aiSuggested: false },
        { group: casaGroup._id, title: "Orange Fiber 200Mbps Internet", description: "High-speed home Wi-Fi", amount: 399, currency: "MAD", category: "Utilities", paidBy: youssef._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(1, 10), notes: "Monthly fiber subscription", aiSuggested: false },
        { group: casaGroup._id, title: "Carrefour Market Bulk Restock", description: "Olive oil, pasta, coffee pods, household supplies", amount: 820, currency: "MAD", category: "Groceries", paidBy: sara._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(1, 16), notes: "Pantry restock", aiSuggested: false },
        { group: atlasGroup._id, title: "SUV Car Rental & Fuel", description: "3-day rental for Atlas mountains trip", amount: 1480, currency: "MAD", category: "Transport", paidBy: karim._id, splitMethod: "equal", participantIds: atlasIds, excluded: [], expenseDate: monthsAgo(1, 20), notes: "Full tank return included", aiSuggested: false },
        { group: familyGroup._id, title: "Pharmacy & Wellness Supplies", description: "Family vitamins and pharmacy items", amount: 460, currency: "MAD", category: "Health", paidBy: lina._id, splitMethod: "percentage", participantIds: famIds, excluded: [], rawShares: [{ userId: nadia._id.toString(), percentage: 50 }, { userId: lina._id.toString(), percentage: 25 }, { userId: youssef._id.toString(), percentage: 25 }], expenseDate: monthsAgo(1, 14), notes: "Routine family pharmacy order", aiSuggested: false },
        { group: casaGroup._id, title: "October Rent & Building Syndic", description: "Rent plus syndic fee", amount: 6650, currency: "MAD", category: "Rent & Housing", paidBy: nadia._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(2, 3), notes: "Included building cleaning fee", aiSuggested: false },
        { group: casaGroup._id, title: "Sushi & Rooftop Team Dinner", description: "Apartment celebration dinner", amount: 960, currency: "MAD", category: "Dining", paidBy: karim._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(2, 18), notes: "Celebration dinner", aiSuggested: false },
        { group: casaGroup._id, title: "September Rent & Utilities", description: "Initial semester housing expense", amount: 6900, currency: "MAD", category: "Rent & Housing", paidBy: nadia._id, splitMethod: "equal", participantIds: casaIds, excluded: [], expenseDate: monthsAgo(3, 5), notes: "September apartment lease", aiSuggested: false },
    ];
    const createdExpenses = [];
    for (const item of rawExpenses) {
        const calc = (0, finance_service_1.calculateExpenseShares)({
            totalAmount: item.amount,
            splitMethod: item.splitMethod,
            participantIds: item.participantIds,
            excludedMemberIds: item.excluded,
            rawShares: item.rawShares,
        });
        const exp = await Expense_1.Expense.create({
            group: item.group,
            title: item.title,
            description: item.description,
            amount: item.amount,
            currency: item.currency,
            category: item.category,
            paidBy: item.paidBy,
            splitMethod: item.splitMethod,
            splitBetween: calc.splitBetween,
            excludedMembers: calc.excludedMembers,
            shares: calc.shares,
            expenseDate: item.expenseDate,
            notes: item.notes,
            aiSuggested: item.aiSuggested,
            createdBy: item.paidBy,
        });
        createdExpenses.push(exp);
    }
    await Settlement_1.Settlement.insertMany([
        { group: casaGroup._id, paidBy: youssef._id, receivedBy: nadia._id, amount: 1600, currency: "MAD", status: "completed", paymentDate: monthsAgo(0, 2), paymentMethod: "bank_transfer", notes: "December rent share via CIH transfer", createdBy: youssef._id, confirmedBy: nadia._id, confirmedAt: monthsAgo(0, 2) },
        { group: casaGroup._id, paidBy: sara._id, receivedBy: nadia._id, amount: 1600, currency: "MAD", status: "pending", paymentDate: monthsAgo(0, 5), paymentMethod: "mobile_pay", notes: "Pending confirmation for December rent transfer", createdBy: sara._id },
        { group: atlasGroup._id, paidBy: sara._id, receivedBy: nadia._id, amount: 1050, currency: "MAD", status: "pending", paymentDate: monthsAgo(0, 4), paymentMethod: "cash", notes: "Riad share settlement", createdBy: sara._id },
        { group: familyGroup._id, paidBy: youssef._id, receivedBy: nadia._id, amount: 225, currency: "MAD", status: "completed", paymentDate: monthsAgo(1, 22), paymentMethod: "bank_transfer", notes: "Family market share", createdBy: youssef._id, confirmedBy: nadia._id, confirmedAt: monthsAgo(1, 22) },
    ]);
    const hvacExpense = createdExpenses.find((e) => e.title.includes("Emergency HVAC"));
    const riadExpense = createdExpenses.find((e) => e.title.includes("Boutique Riad"));
    const groceriesExpense = createdExpenses.find((e) => e.title.includes("Marjane Weekly"));
    if (hvacExpense && riadExpense && groceriesExpense) {
        await Alert_1.Alert.insertMany([
            { group: casaGroup._id, expense: hvacExpense._id, severity: "review_needed", category: "category_spike", reason: "Utilities expense of 3,850.00 MAD is 7.1x higher than the group's recent utilities average (540.00 MAD), and note mentions landlord reimbursement verification.", confidence: 0.93, reviewStatus: "open" },
            { group: atlasGroup._id, expense: riadExpense._id, severity: "watch", category: "high_amount", reason: "Single accommodation charge of 4,200.00 MAD represents 79% of Marrakech Atlas Retreat spending this month.", confidence: 0.84, reviewStatus: "open" },
            { group: casaGroup._id, expense: groceriesExpense._id, severity: "info", category: "split_inconsistency", reason: "Sara El Amrani was excluded from this split based on the expense note ('Sara was absent this week').", confidence: 0.88, reviewStatus: "confirmed_legit", reviewNotes: "Verified — Sara was traveling in Rabat.", reviewedBy: nadia._id, reviewedAt: monthsAgo(0, 3) },
        ]);
    }
    await Notification_1.Notification.insertMany([
        { user: nadia._id, group: casaGroup._id, type: "unusual_alert", title: "Review Needed: Emergency HVAC Compressor Repair", message: "AI Anomaly Guard flagged a 3,850.00 MAD Utilities spike in Casa Oasis Apartment.", link: "/alerts", isRead: false },
        { user: nadia._id, group: casaGroup._id, type: "settlement_proposed", title: "Settlement Pending Confirmation", message: "Sara El Amrani proposed a 1,600.00 MAD mobile pay settlement.", link: "/settlements", isRead: false },
        { user: nadia._id, group: atlasGroup._id, type: "expense_added", title: "New Expense in Marrakech Atlas Retreat", message: "Lina Mansouri logged Agafay Sunset Dinner (1,120.00 MAD).", link: "/expenses", isRead: true },
        { user: nadia._id, group: casaGroup._id, type: "monthly_digest", title: "Monthly Financial Digest Available", message: "Your AI spending insights and group settlement summary are ready.", link: "/digest", isRead: false },
    ]);
    const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    await MonthlyDigest_1.MonthlyDigest.create({
        month: currentMonthKey,
        generatedBy: nadia._id,
        currency: "MAD",
        totalSpending: 17600,
        previousMonthSpending: 9559,
        changePercentage: 84.1,
        categoryBreakdown: [
            { category: "Rent & Housing", amount: 6400, percentage: 36.4, count: 1 },
            { category: "Utilities", amount: 4390, percentage: 24.9, count: 2 },
            { category: "Travel", amount: 4200, percentage: 23.9, count: 1 },
            { category: "Groceries", amount: 1580, percentage: 9.0, count: 2 },
            { category: "Dining", amount: 1120, percentage: 6.4, count: 1 },
        ],
        topContributors: [
            { user: nadia._id, name: "Nadia Ouchchikh", totalPaid: 11500, expenseCount: 3 },
            { user: karim._id, name: "Karim Bennani", totalPaid: 4530, expenseCount: 2 },
            { user: lina._id, name: "Lina Mansouri", totalPaid: 1120, expenseCount: 1 },
            { user: sara._id, name: "Sara El Amrani", totalPaid: 540, expenseCount: 1 },
        ],
        outstandingBalances: [
            { fromUser: sara._id.toString(), fromName: "Sara El Amrani", toUser: nadia._id.toString(), toName: "Nadia Ouchchikh", amount: 1600 },
        ],
        unusualExpenses: [
            { expenseId: hvacExpense?._id.toString() ?? "", title: "Emergency HVAC Compressor Repair", amount: 3850, severity: "review_needed", reason: "7.1x higher than recent Utilities average; landlord reimbursement note detected." },
        ],
        insights: [
            "Monthly spending increased by 84.1% compared to last month, driven primarily by the Marrakech Atlas Retreat booking (4,200 MAD) and the emergency HVAC repair (3,850 MAD).",
            "Rent & Housing remains your largest recurring category at 36.4% of total spend (6,400 MAD).",
            "Nadia Ouchchikh covered 65% of upfront group expenses this month across 3 shared groups.",
        ],
        recommendations: [
            "Confirm Sara El Amrani's pending 1,600.00 MAD settlement in Casa Oasis Apartment to reduce open receivables.",
            "Follow up on the flagged 3,850.00 MAD HVAC repair with your landlord to clarify whether it can be offset against January rent.",
            "Consider setting a dedicated Travel sub-budget before the next group trip.",
        ],
        source: "fallback",
    });
    await AuditLog_1.AuditLog.insertMany([
        { actor: nadia._id, actorName: nadia.name, group: casaGroup._id, action: "GROUP_CREATED", entityType: "group", entityId: casaGroup._id.toString(), details: { name: casaGroup.name, currency: "MAD" } },
        { actor: karim._id, actorName: karim.name, group: casaGroup._id, action: "EXPENSE_CREATED", entityType: "expense", entityId: hvacExpense?._id.toString(), details: { title: "Emergency HVAC Compressor Repair", amount: 3850 } },
        { actor: youssef._id, actorName: youssef.name, group: casaGroup._id, action: "SETTLEMENT_COMPLETED", entityType: "settlement", details: { amount: 1600, method: "bank_transfer" } },
    ]);
    console.log("Demo data seeded successfully.");
}
