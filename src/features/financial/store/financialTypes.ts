export type TransactionType = "income" | "expense" | "salary";

export interface FinancialOverview {
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitMargin: string;
  totalInventoryValue?: number;
  lowStockItems?: number;
  outOfStock?: number;
  costOfWasteMonthly?: number;
}

export interface Transaction {
  _id: string;
  type: TransactionType;
  statement: string;
  amount: number;
  date: string;
  category: string;
  isSalary?: boolean;
  reference?: string;
  createdAt?: string;
}

export interface FinancialOverviewResponse extends FinancialOverview {}

export interface GetTransactionsResponse {
  transactions: Transaction[];
}

export interface CreateTransactionRequest {
  type: TransactionType;
  amount: number;
  statement: string;
  category: string;
  date: string;
  isSalary?: boolean;
}

export interface CreateTransactionResponse {
  transaction: Transaction;
}

export type FinancialOperation = "fetchOverview" | "fetchTransactions" | "createTransaction";

export interface FinancialLoadingState {
  fetchOverview: boolean;
  fetchTransactions: boolean;
  createTransaction: boolean;
}

export interface FinancialErrorState {
  fetchOverview: string | null;
  fetchTransactions: string | null;
  createTransaction: string | null;
}

export interface FinancialState {
  overview: FinancialOverview | null;
  transactions: Transaction[];
  loading: FinancialLoadingState;
  errors: FinancialErrorState;
  successMessage: string | null;
}
