import type { CustomAccess } from "./custom-users";

export type UserRole =
  | "Admin"
  | "Sales"
  | "Warehouse"
  | "Supervisor"
  | "LabelChecker"
  | "Driver"
  | string;

export type AppEnvironment = "stl" | "shmp";

export interface HrCompanyAccess {
  companyId: string;
  canViewSalary?: boolean;
  canEditAttendance?: boolean;
  canViewVisa?: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  token: string;
  mobileNumber?: string;
  isSuperAdmin?: boolean;
  environments?: AppEnvironment[];
  hrCompanyAccess?: HrCompanyAccess[];
  /** Linked fleet Driver id when role is Driver. */
  driverId?: string;
  /** Set for accounts created in User management. */
  customAccess?: CustomAccess;
  /**
   * Extra sections granted to a sales login, on top of the sales app.
   * Example: "approvals".
   */
  extraModules?: string[];
  /** Lists a warehouse login may open. Admins are not limited by this. */
  warehouseLists?: {
    customs: boolean;
    loadList: boolean;
    zeroList: boolean;
  };
}

export type FleetScope = "stl" | "shmp";

export interface Driver {
  _id: string;
  name: string;
  phoneNo: string;
  scope?: FleetScope;
  photos?: FleetPhoto[];
  hasLogin?: boolean;
  loginEmail?: string | null;
  loginUserId?: string | null;
}

export interface FleetPhoto {
  _id: string;
  fileName: string;
  contentType?: string;
  fileId: string;
  uploadedAt?: string;
}

export interface VehicleDocument {
  _id: string;
  name: string;
  fileName: string;
  contentType?: string;
  fileId: string;
  uploadedAt?: string;
}

export interface VehiclePermitFile {
  _id: string;
  fileName: string;
  contentType?: string;
  fileId: string;
  uploadedAt?: string;
}

export interface VehicleExtras {
  purchaseYear?: number | null;
  price?: number | null;
  purchaseFrom?: string | null;
  mulkyaExpiry?: string | null;
  insurancePremium?: number | null;
  sharjahExpiry?: string | null;
  sharjahPermit?: VehiclePermitFile | null;
  note?: string | null;
  documents?: VehicleDocument[];
  photos?: FleetPhoto[];
}

export interface Vehicle extends VehicleExtras {
  _id: string;
  value: number | string;
  scope?: FleetScope;
  driverId?: string | null;
  driverName?: string | null;
}

export interface VehicleMaintenance {
  _id: string;
  vehicleId: string;
  title: string;
  amount: number;
  description: string;
  date: string;
  createdAt?: string;
  invoiceFileId?: string;
  invoiceFileName?: string;
}

export interface StoreProfile {
  _id: string;
  storeName?: string;
  name?: string;
  alias?: string;
  addressLine1?: string;
  addressLine2?: string;
  addressLine3?: string;
  mobileNumber?: string;
  email?: string;
  salesman?: string | { name?: string; _id?: string };
  salesPerson?: string | { name?: string; _id?: string };
  salesPersons?: Array<string | { name?: string; _id?: string }>;
  primarySalesPersons?: Array<string | { name?: string; _id?: string }>;
  orderBlocked?: boolean;
  isTemp?: boolean;
  isTempStore?: boolean;
  marks?: string;
  city?: string;
  country?: string;
  uid?: string;
  trnNo?: string | number;
  contactNumber?: string;
  tradeLicenseExpiry?: string | Date | null;
  trnDocumentUrl?: string;
  tradeLicenseDocumentUrl?: string;
  eidNumber?: string;
  eidDocumentFileName?: string;
  eidDocumentUrl?: string;
  copyCount?: number;
  companies?: string[];
  environment?: string;
  [key: string]: unknown;
}

export interface ProfileUser {
  _id: string;
  name: string;
  email?: string;
  mobileNumber?: string;
  role?: string;
  [key: string]: unknown;
}

export interface ProductArtworkFile {
  fileName: string;
  contentType: string;
  size: number;
  url: string;
}

export interface Product {
  _id: string;
  itemRef?: string;
  itemName?: string;
  barCode?: string;
  barcode?: string;
  unit?: string;
  ratio?: number;
  /** Sets, boxes, or pieces in one outer carton. Order value uses this, not pieces per carton. */
  cartonRatioValue?: number;
  sellingPrice?: number;
  currentStorePrice?: number;
  isDisplay?: boolean;
  inQty?: { amountInCartons?: number; amountInUnits?: number };
  amountInCartons?: number;
  amountInUnits?: number;
  category?:
    | string
    | {
        _id?: string;
        subCategory?: string;
        masterCategory?: string;
        masterCategoryId?: string;
      };
  categoryId?: string;
  subCategoryId?: string;
  masterCategoryId?: string;
  masterCategoryName?: string;
  /** SHMP manufacturing taxonomy (not STL Category). */
  shmpCategoryId?: string;
  shmpMasterCategory?: string;
  shmpSubCategory?: string;
  source?: string;
  ownInventory?: boolean;
  imagePath?: string | string[];
  imageCount?: number;
  artwork?: ProductArtworkFile[];
  company?: string | { _id?: string; name?: string; prefix?: string };
  storeItemCode?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface SalesCartLine {
  productId: string;
  itemName: string;
  itemRef: string;
  unit: string;
  /** Pieces per carton. Used for stock and piece quantity, not order value. */
  ratio: number;
  /** Carton ratio used to price a carton line. Falls back to `ratio` when unset. */
  cartonRatioValue?: number;
  storeCost: number;
  /** Catalog / original unit price when the line was added. */
  catalogStoreCost: number;
  quantityReq: number;
  unitReq: string;
  categoryId: string;
  masterCategoryId: string;
}

export interface PendingOrder {
  _id: string;
  tempOrderInvoiceNo?: string;
  invoiceNumber?: string;
  storeName?: string;
  store?: {
    storeName?: string;
    name?: string;
    _id?: string;
    alias?: string;
    marks?: string;
    city?: string;
    country?: string;
  };
  totalAmount?: number;
  amount?: number;
  quantity?: number;
  qty?: number;
  date?: string;
  createdAt?: string;
  removalDate?: string;
  assignee?: string | { name?: string };
  firstCheck?: boolean;
  doubleCheck?: boolean;
  loadCheck?: boolean;
  unloaded?: boolean;
  invoiceGenerated?: boolean;
  totalPkg?: number;
  isGRV?: boolean;
  isDraft?: boolean;
  isTempStore?: boolean;
  city?: string;
  country?: string;
  status?: string;
  [key: string]: unknown;
}

export interface WarehouseCounts {
  pendingCheckCount: number;
  firstCheckCount: number;
  doubleCheckCount: number;
  loadCheckCount: number;
  unloadedCount: number;
  totalPkgCount: number;
}

export type WarehouseCheckStep = 1 | 2 | 3;

export interface WarehouseCheckProduct {
  _id?: string;
  itemName?: string;
  itemRef?: string;
  unit?: string;
  ratio?: number;
  barcode?: string;
  stockCheck?: boolean;
  inQty?: { amountInCartons?: number; amountInUnits?: number };
}

export interface WarehouseCheckLine {
  product?: string | WarehouseCheckProduct;
  itemName?: string;
  itemRef?: string;
  unit?: string;
  ratio?: number;
  quantityReq?: number;
  quantityAv?: number;
  unitReq?: string;
  unitAv?: string;
  firstCheck?: boolean;
  doubleCheck?: boolean;
  loadCheck?: boolean;
  isChecked?: boolean;
  cartonId?: number[];
}

export interface WarehouseCheckOrder {
  _id: string;
  tempOrderInvoiceNo?: string;
  invoiceNumber?: string;
  date?: string;
  createdAt?: string;
  assignee?: string | { name?: string };
  driver?: string;
  vehicle?: string | number;
  firstCheck?: boolean;
  doubleCheck?: boolean;
  loadCheck?: boolean;
  unloaded?: boolean;
  invoiceGenerated?: boolean;
  stockDeducted?: boolean;
  status?: string;
  isTempStore?: boolean;
  totalPkg?: number;
  store?:
    | string
    | {
        _id?: string;
        storeName?: string;
        name?: string;
        marks?: string;
        alias?: string;
        city?: string;
        country?: string;
      };
  productDetails?: WarehouseCheckLine[];
}

export interface GrvInner {
  isGRV?: boolean;
  grvQty?: number;
  grvUnit?: string;
}

export interface DamagedInner {
  isDamaged?: boolean;
  damagedQty?: number;
  damagedUnit?: string;
}

export interface GrvLineProduct {
  _id?: string;
  itemName?: string;
  itemRef?: string;
  unit?: string;
  ratio?: number;
  masterCategoryId?: string;
  inQty?: { amountInCartons?: number; amountInUnits?: number };
}

export interface GrvLine {
  product?: string | GrvLineProduct;
  itemName?: string;
  itemRef?: string;
  unit?: string;
  ratio?: number;
  categoryId?: string;
  storeCost?: number;
  aggregateCost?: number;
  quantityAv?: number;
  unitAv?: string;
  isDamaged?: boolean;
  grv?: GrvInner;
  damaged?: DamagedInner;
  [key: string]: unknown;
}

export interface GrvOrder {
  _id: string;
  invoiceNumber?: string;
  storeName?: string;
  store?: { _id?: string; storeName?: string; name?: string };
  sales?: string | { _id?: string; name?: string };
  totalAmount?: number;
  totalCost?: number;
  createdAt?: string;
  date?: string;
  productDetails?: GrvLine[];
  categoryList?: { masterCategoryId?: string; isGRV?: boolean; isDone?: boolean }[];
  isGRV?: boolean;
  [key: string]: unknown;
}

export type GrvDisposition = "inventory" | "damaged";

export interface PaymentRecord {
  _id: string;
  amountPaid?: number;
  balance?: number;
  date?: string;
  currency?: string;
  paymentMode?: string;
  note?: string;
  chequeNo?: number | string;
  order?:
    | string
    | {
        _id?: string;
        totalCost?: number;
        invoiceNumber?: string;
        date?: string;
        store?: { storeName?: string; name?: string };
      };
  [key: string]: unknown;
}

export interface PdcRecord {
  _id: string;
  amount?: number;
  givenDate?: string;
  chequeDate?: string;
  creditDays?: number;
  order?:
    | string
    | {
        _id?: string;
        totalCost?: number;
        invoiceNumber?: string;
        date?: string;
      };
  [key: string]: unknown;
}

export type ApprovalStatus = "none" | "pending" | "approved" | "rejected";

export interface ApprovalLineItem {
  product?:
    | string
    | {
        _id?: string;
        itemName?: string;
        itemRef?: string;
        sellingPrice?: number;
        unit?: string;
        ratio?: number;
        cartonRatioValue?: number;
      };
  itemName?: string;
  itemRef?: string;
  categoryId?: string;
  storeCost?: number;
  catalogStoreCost?: number;
  priceChangeReq?: boolean;
  aggregateCost?: number;
  quantityReq?: number;
  quantityAv?: number;
  unitReq?: string;
  unitAv?: string;
  isChecked?: boolean;
  cartonId?: number[];
  [key: string]: unknown;
}

export interface ApprovalOrder {
  _id: string;
  tempOrderInvoiceNo?: string;
  invoiceType?: string;
  billOfEntry?: number | string;
  note?: string;
  discount?: number;
  isVat?: boolean;
  status?: string;
  isDraft?: boolean;
  isTempStore?: boolean;
  totalQuantity?: number;
  totalCost?: number;
  payableAmount?: number;
  payableEdited?: boolean;
  unitPriceEdited?: boolean;
  needsApproval?: boolean;
  approvalStatus?: ApprovalStatus | string;
  isAdminApproved?: boolean;
  invoiceNumber?: string;
  rejectNote?: string;
  date?: string;
  createdAt?: string;
  updatedAt?: string;
  sales?: string | { _id?: string; name?: string; email?: string };
  placedBy?: string | { _id?: string; name?: string; email?: string };
  company?: string | { _id?: string; name?: string; prefix?: string };
  storeName?: string;
  store?:
    | string
    | {
        _id?: string;
        storeName?: string;
        name?: string;
      };
  productDetails?: ApprovalLineItem[];
  categoryList?: { masterCategoryId?: string; isDone?: boolean }[];
  [key: string]: unknown;
}
