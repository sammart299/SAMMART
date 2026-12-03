import { auth, db } from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const form = document.getElementById("account-form");
const emailInput = document.getElementById("account-email");
const passwordInput = document.getElementById("account-password");
const status = document.getElementById("account-status");
const submitButton = document.getElementById("account-submit");
const modeButton = document.getElementById("account-mode");
const logoutButton = document.getElementById("account-logout");
const dashboard = document.getElementById("customer-dashboard");
const dashboardEmail = document.getElementById("dashboard-email");
const ordersMessage = document.getElementById("orders-message");
const ordersList = document.getElementById("orders-list");
const adminDashboard = document.getElementById("admin-dashboard");
const adminOrdersMessage = document.getElementById("admin-orders-message");
const adminOrdersList = document.getElementById("admin-orders-list");
const accountUid = document.getElementById("account-uid");
const roleMessage = document.getElementById("account-role-message");
const sellerSection = document.getElementById("seller-section");
const sellerDashboard = document.getElementById("seller-dashboard");
const sellerForm = document.getElementById("seller-application-form");
const sellerApplyButton = document.getElementById("seller-apply-button");
const sellerApplicationStatus = document.getElementById("seller-application-status");
const adminSellers = document.getElementById("admin-sellers");
const sellerAdminMessage = document.getElementById("seller-admin-message");
const sellerAdminList = document.getElementById("seller-admin-list");
let createMode = false;
const allowedStatuses = ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"];

modeButton.addEventListener("click", () => {
  createMode = !createMode;
  submitButton.textContent = createMode ? "Create account" : "Sign in";
  modeButton.textContent = createMode ? "Already registered? Sign in" : "New customer? Create account";
  status.textContent = "";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  if (password.length < 6) {
    status.textContent = "Password must be at least 6 characters.";
    return;
  }
  submitButton.disabled = true;
  status.textContent = "Please wait...";
  try {
    if (createMode) {
      await createUserWithEmailAndPassword(auth, email, password);
      status.textContent = "Account created successfully.";
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      status.textContent = "Signed in successfully.";
    }
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
    status.textContent = "You have signed out.";
  } catch (error) {
    status.textContent = error.message;
  }
});

function showOrder(orderId, order) {
  const card = document.createElement("article");
  card.className = "order-item";
  const heading = document.createElement("strong");
  heading.textContent = "Order #" + orderId;
  const details = document.createElement("span");
  details.textContent = order.productName || "Order details unavailable";
  const meta = document.createElement("small");
  const amount = Number(order.totalAmount);
  const amountText = Number.isFinite(amount) ? "₹" + amount.toFixed(2) : "Amount pending";
  const date = order.createdAt?.toDate ? order.createdAt.toDate().toLocaleDateString("en-IN") : "Date pending";
  meta.textContent = amountText + " · " + date + " · " + (order.status || "Pending");
  card.append(heading, details, meta);
  return card;
}

async function loadCustomerOrders(user) {
  ordersList.replaceChildren();
  ordersMessage.textContent = "Loading your orders...";
  try {
    const ordersQuery = query(collection(db, "orders"), where("userId", "==", user.uid));
    const snapshot = await getDocs(ordersQuery);
    if (snapshot.empty) {
      ordersMessage.textContent = "No orders yet.";
      return;
    }
    const orders = snapshot.docs.map(item => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    ordersMessage.textContent = orders.length + (orders.length === 1 ? " order found." : " orders found.");
    orders.forEach(order => ordersList.append(showOrder(order.id, order)));
  } catch (error) {
    console.error("Could not load customer orders:", error);
    ordersMessage.textContent = error.code === "permission-denied"
      ? "Order history is waiting for secure Firestore rules."
      : "Order database is not ready yet. Please try again after Firestore setup.";
  }
}

function makeAdminOrder(order) {
  const card = document.createElement("article");
  card.className = "admin-order-item";
  const heading = document.createElement("strong");
  heading.textContent = "Order #" + order.id;
  const details = document.createElement("span");
  details.textContent = (order.productName || "Order details unavailable") +
    " · ₹" + (Number(order.totalAmount) || 0).toFixed(2);
  const controls = document.createElement("div");
  controls.className = "admin-order-controls";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Order status");
  allowedStatuses.forEach(value => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
  select.value = allowedStatuses.includes(order.status) ? order.status : "Pending";
  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Save status";
  const feedback = document.createElement("small");
  save.addEventListener("click", async () => {
    save.disabled = true;
    feedback.textContent = "Saving...";
    try {
      await updateDoc(doc(db, "orders", order.id), { status: select.value });
      feedback.textContent = "Status updated.";
    } catch (error) {
      console.error("Status update failed:", error);
      feedback.textContent = error.code === "permission-denied"
        ? "Firestore admin update rules are not enabled yet."
        : "Could not update status. Please try again.";
    } finally {
      save.disabled = false;
    }
  });
  controls.append(select, save);
  card.append(heading, details, controls, feedback);
  return card;
}

async function loadAdminOrders() {
  adminOrdersList.replaceChildren();
  adminOrdersMessage.textContent = "Loading all orders...";
  try {
    const snapshot = await getDocs(collection(db, "orders"));
    if (snapshot.empty) {
      adminOrdersMessage.textContent = "No orders have been placed yet.";
      return;
    }
    const orders = snapshot.docs.map(item => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    adminOrdersMessage.textContent = orders.length + (orders.length === 1 ? " order." : " orders.");
    orders.forEach(order => adminOrdersList.append(makeAdminOrder(order)));
  } catch (error) {
    console.error("Admin orders unavailable:", error);
    adminOrdersMessage.textContent = error.code === "permission-denied"
      ? "Admin permission is not configured in Firestore Rules yet."
      : "Could not load orders. Please try again.";
  }
}

async function submitSellerApplication(event) {
  event.preventDefault();
  const user = auth.currentUser;
  if (!user) return;
  sellerApplyButton.disabled = true;
  sellerApplicationStatus.textContent = "Submitting application...";
  try {
    await addDoc(collection(db, "sellerApplications"), {
      userId: user.uid, email: user.email || "",
      businessName: document.getElementById("seller-business").value.trim(),
      phone: document.getElementById("seller-phone").value.trim(),
      gstNumber: document.getElementById("seller-gst").value.trim(),
      address: document.getElementById("seller-address").value.trim(),
      status: "Pending", createdAt: serverTimestamp()
    });
    sellerForm.reset();
    sellerApplicationStatus.textContent = "Application submitted. Waiting for admin approval.";
  } catch (error) {
    console.error("Seller application failed:", error);
    sellerApplicationStatus.textContent = error.code === "permission-denied"
      ? "Firestore rules for seller applications need to be published first."
      : "Could not submit application. Please try again.";
  } finally { sellerApplyButton.disabled = false; }
}

function renderSellerApplication(item) {
  const card = document.createElement("article");
  card.className = "admin-order-item";
  const title = document.createElement("strong");
  title.textContent = item.businessName || "Seller application";
  const details = document.createElement("span");
  details.textContent = (item.email || "") + " · " + (item.phone || "") + " · GSTIN: " + (item.gstNumber || "Not provided");
  const address = document.createElement("small");
  address.textContent = item.address || "";
  const state = document.createElement("small");
  state.textContent = "Status: " + (item.status || "Pending");
  card.append(title, details, address, state);
  if ((item.status || "Pending") === "Pending") {
    const actions = document.createElement("div");
    actions.className = "admin-order-controls";
    ["Approved", "Rejected"].forEach(nextStatus => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = nextStatus;
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await updateDoc(doc(db, "sellerApplications", item.id), { status: nextStatus });
          state.textContent = "Status: " + nextStatus;
          actions.remove();
        } catch (error) {
          console.error("Seller review failed:", error);
          state.textContent = "Could not update. Check Firestore rules.";
          button.disabled = false;
        }
      });
      actions.append(button);
    });
    card.append(actions);
  }
  return card;
}

async function loadSellerApplications() {
  sellerAdminList.replaceChildren();
  sellerAdminMessage.textContent = "Loading applications...";
  try {
    const snapshot = await getDocs(collection(db, "sellerApplications"));
    if (snapshot.empty) { sellerAdminMessage.textContent = "No seller applications yet."; return; }
    const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    sellerAdminMessage.textContent = items.length + " application(s).";
    items.forEach(item => sellerAdminList.append(renderSellerApplication(item)));
  } catch (error) {
    console.error("Could not load seller applications:", error);
    sellerAdminMessage.textContent = error.code === "permission-denied"
      ? "Seller application Firestore rules are not published yet."
      : "Could not load seller applications.";
  }
}

sellerForm.addEventListener("submit", submitSellerApplication);

async function checkAccountRole(user) {
  adminDashboard.hidden = true;
  adminSellers.hidden = true;
  sellerDashboard.hidden = true;
  accountUid.textContent = user.uid;
  roleMessage.textContent = "Checking account role...";
  try {
    // Admin UI is restricted to the separately configured admin account.
    const isAdminAccount = user.uid === "lo50SndtgPWLj9GMksBRxYth6d93";
    if (isAdminAccount) {
      roleMessage.textContent = "Admin access enabled.";
      adminDashboard.hidden = false;
      adminSellers.hidden = false;
      sellerSection.hidden = true;
      await Promise.all([loadAdminOrders(), loadSellerApplications()]);
      return;
    }

    // Seller access is displayed only when the trusted users/{uid} document
    // already contains role: "seller". Approval alone does not grant this role.
    const profile = await getDoc(doc(db, "users", user.uid));
    const role = profile.exists() ? String(profile.data().role || "").trim().toLowerCase() : "";
    if (role === "seller") {
      roleMessage.textContent = "Seller account active.";
      sellerDashboard.hidden = false;
      sellerSection.hidden = true;
    } else {
      roleMessage.textContent = "Customer account. Seller access is not active yet.";
      sellerSection.hidden = false;
    }
  } catch (error) {
    console.error("Role check failed:", error);
    roleMessage.textContent = error.code === "permission-denied"
      ? "Account role cannot be read. Check the user's Firestore read permission."
      : "Could not check account role.";
  }
}

window.addEventListener("sammart-order-created", () => {
  if (auth.currentUser) loadCustomerOrders(auth.currentUser);
});

onAuthStateChanged(auth, async user => {
  document.getElementById("account-signed-in").hidden = !user;
  form.hidden = !!user;
  dashboard.hidden = !user;
  sellerSection.hidden = !user;
  if (user) dashboard.append(sellerSection);
  adminDashboard.hidden = true;
  adminSellers.hidden = true;
  if (user) {
    document.getElementById("account-user").textContent = user.email || "Signed in";
    dashboardEmail.textContent = user.email || "Email not available";
    status.textContent = "You are signed in.";
    await Promise.all([loadCustomerOrders(user), checkAccountRole(user)]);
  } else {
    dashboardEmail.textContent = "";
    accountUid.textContent = "";
    roleMessage.textContent = "";
    ordersList.replaceChildren();
    ordersMessage.textContent = "Sign in to view your orders.";
  }
});
