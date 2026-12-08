import { auth, db, storage } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { addDoc, collection, getDocs, query, where, serverTimestamp, doc, updateDoc, getDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const CLOUDINARY_CLOUD_NAME = "lhoyi9kt";
const CLOUDINARY_UPLOAD_PRESET = "sammart_products";

const grid = document.getElementById("product-grid");
const searchForm = document.getElementById("search-form");
const searchInput = document.getElementById("search-input");
const cartCount = document.getElementById("cart-count");
const cartButton = document.querySelector(".cart-button");
const checkoutPanel = document.getElementById("checkout-panel");
const cartItems = document.getElementById("cart-items");
const checkoutTotal = document.getElementById("checkout-total");
const checkoutForm = document.getElementById("checkout-form");
const checkoutStatus = document.getElementById("checkout-status");
const placeOrderButton = document.getElementById("place-order");
const cart = [];

document.getElementById("year").textContent = new Date().getFullYear();
const sellerProductForm = document.getElementById("seller-product-form");
const productFormStatus = document.getElementById("product-form-status");
const productSubmit = document.getElementById("product-submit");
const sellerProductsList = document.getElementById("seller-products-list");
const sellerProductsStatus = document.getElementById("seller-products-status");

async function loadProducts() {
  try {
    const snapshot = await getDocs(query(collection(db, "products"), where("active", "==", true)));
    if (snapshot.empty) {
      grid.replaceChildren();
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No products listed yet. Please check back soon.";
      grid.append(empty);
      document.getElementById("result-count").textContent = "0 products";
      return;
    }
    grid.replaceChildren();
    snapshot.docs.forEach(item => {
      const p = item.data();
      const card = document.createElement("article");
      card.className = "product-card";
      card.dataset.productName = p.name || "Product";
      card.dataset.productPrice = String(Number(p.price) || 0);
      const imageUrls = Array.isArray(p.imageUrls) && p.imageUrls.length
        ? p.imageUrls : (p.imageUrl ? [p.imageUrl] : []);
      const gallery = document.createElement("div");
      gallery.className = "product-gallery";
      if (imageUrls.length) {
        imageUrls.forEach((url, index) => {
          const img = document.createElement("img");
          img.className = index === 0 ? "product-photo" : "product-thumbnail";
          img.src = url;
          img.alt = (p.name || "Product") + " image " + (index + 1);
          gallery.append(img);
        });
      }
      const info = document.createElement("div");
      info.className = "product-info";
      const category = document.createElement("span");
      category.className = "category";
      category.textContent = p.category || "General";
      const title = document.createElement("h3");
      title.textContent = p.name || "Product";
      const price = document.createElement("p");
      price.className = "price";
      price.textContent = "₹" + Number(p.price || 0).toFixed(2);
      const button = document.createElement("button");
      button.className = "add-button";
      button.type = "button";
      button.textContent = "Add to cart";
      info.append(category, title, price, button);
      card.append(gallery, info);
      grid.append(card);
    });
    document.getElementById("result-count").textContent = snapshot.size + " product(s)";
  } catch (error) {
    console.warn("Product catalogue not available yet:", error);
  }
}

async function loadSellerProducts() {
  const user = auth.currentUser;
  if (!user || !sellerProductsList) return;
  sellerProductsList.replaceChildren();
  sellerProductsStatus.textContent = "Loading your products...";
  try {
    const ownProducts = await getDocs(query(
      collection(db, "products"),
      where("sellerId", "==", user.uid)
    ));
    if (ownProducts.empty) {
      sellerProductsStatus.textContent = "You have not added any products yet.";
      return;
    }
    sellerProductsStatus.textContent = ownProducts.size + " product(s) in your seller account.";
    ownProducts.docs.forEach(item => {
      const product = item.data();
      const row = document.createElement("article");
      row.className = "seller-product-row";
      const details = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = product.name || "Unnamed product";
      const meta = document.createElement("small");
      meta.textContent = (product.category || "General") + " · ₹" +
        Number(product.price || 0).toFixed(2) + " · " +
        (product.active === false ? "Hidden" : "Visible in store");
      details.append(name, meta);
      const actions = document.createElement("div");
      actions.className = "seller-product-actions";

      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.addEventListener("click", async () => {
        const nextName = window.prompt("Product name:", product.name || "");
        if (nextName === null) return;
        const nextCategory = window.prompt("Category:", product.category || "");
        if (nextCategory === null) return;
        const nextPriceText = window.prompt("Price (₹):", String(product.price || ""));
        if (nextPriceText === null) return;
        const nextDescription = window.prompt("Description:", product.description || "");
        if (nextDescription === null) return;
        const nextPrice = Number(nextPriceText);
        if (!nextName.trim() || !nextCategory.trim() || !nextDescription.trim() ||
            !Number.isFinite(nextPrice) || nextPrice <= 0) {
          sellerProductsStatus.textContent = "Enter a name, category, description and valid price.";
          return;
        }
        edit.disabled = true;
        sellerProductsStatus.textContent = "Saving product changes...";
        try {
          await updateDoc(doc(db, "products", item.id), {
            name: nextName.trim(),
            category: nextCategory.trim(),
            price: nextPrice,
            description: nextDescription.trim()
          });
          await Promise.all([loadSellerProducts(), loadProducts()]);
          sellerProductsStatus.textContent = "Product updated successfully.";
        } catch (error) {
          console.error("Product edit failed:", error);
          sellerProductsStatus.textContent = error.code === "permission-denied"
            ? "Permission denied. Check the seller product update rule."
            : "Could not edit this product. Please try again.";
          edit.disabled = false;
        }
      });

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.textContent = product.active === false ? "Show in store" : "Hide from store";
      toggle.addEventListener("click", async () => {
        toggle.disabled = true;
        try {
          const nextActive = product.active === false;
          await updateDoc(doc(db, "products", item.id), {
            active: nextActive,
            status: nextActive ? "Active" : "Inactive"
          });
          await Promise.all([loadSellerProducts(), loadProducts()]);
        } catch (error) {
          console.error("Product visibility update failed:", error);
          sellerProductsStatus.textContent = error.code === "permission-denied"
            ? "Permission denied. Check the seller product update rule."
            : "Could not update this product. Please try again.";
          toggle.disabled = false;
        }
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        if (!window.confirm("Delete this product permanently?")) return;
        remove.disabled = true;
        sellerProductsStatus.textContent = "Deleting product...";
        try {
          await deleteDoc(doc(db, "products", item.id));
          await Promise.all([loadSellerProducts(), loadProducts()]);
          sellerProductsStatus.textContent = "Product deleted.";
        } catch (error) {
          console.error("Product delete failed:", error);
          sellerProductsStatus.textContent = error.code === "permission-denied"
            ? "Permission denied. Check the seller product delete rule."
            : "Could not delete this product. Please try again.";
          remove.disabled = false;
        }
      });

      actions.append(edit, toggle, remove);
      row.append(details, actions);
      sellerProductsList.append(row);
    });
  } catch (error) {
    console.error("Could not load seller products:", error);
    sellerProductsStatus.textContent = error.code === "permission-denied"
      ? "Permission denied. Check the seller product read rule."
      : "Could not load your products.";
  }
}

async function uploadProductImage(file) {
  const data = new FormData();
  data.append("file", file);
  data.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
    { method: "POST", body: data }
  );
  const result = await response.json();
  if (!response.ok || !result.secure_url) {
    throw new Error(result.error?.message || "Cloudinary image upload failed.");
  }
  return result.secure_url;
}

if (sellerProductForm) sellerProductForm.addEventListener("submit", async event => {
  event.preventDefault();
  const user = auth.currentUser;
  const files = [...document.getElementById("product-image").files];
  const name = document.getElementById("product-name").value.trim();
  const category = document.getElementById("product-category").value.trim();
  const price = Number(document.getElementById("product-price").value);
  const description = document.getElementById("product-description").value.trim();
  if (!user) { productFormStatus.textContent = "Please sign in first."; return; }
  if (!files.length || files.length > 4 || files.some(file =>
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024)) {
    productFormStatus.textContent = "Choose 1 to 4 JPG, PNG or WebP images. Each image must be under 5 MB.";
    return;
  }
  if (!name || !category || !description || !Number.isFinite(price) || price <= 0) {
    productFormStatus.textContent = "Please enter valid product details.";
    return;
  }
  productSubmit.disabled = true;
  productFormStatus.textContent = "Uploading product images...";
  try {
    const imageUrls = await Promise.all(files.map(uploadProductImage));
    productFormStatus.textContent = "Images uploaded. Saving product details...";
    await addDoc(collection(db, "products"), {
      sellerId: user.uid, name, category, description, price,
      imageUrl: imageUrls[0], imageUrls,
      active: true, status: "Active", createdAt: serverTimestamp()
    });
    sellerProductForm.reset();
    productFormStatus.textContent = "Product added successfully.";
    await Promise.all([loadProducts(), loadSellerProducts()]);
  } catch (error) {
    console.error("Product save failed:", error);
    productFormStatus.textContent = error.code === "permission-denied"
      ? "Image uploaded, but Firestore denied saving the product. Secure products rules need to be enabled."
      : error.message || "Could not add product. Please try again.";
  } finally {
    productSubmit.disabled = false;
  }
});

loadProducts();


function total() {
  return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function renderCart() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  cartCount.textContent = String(count);
  cartItems.replaceChildren();

  if (!cart.length) {
    const empty = document.createElement("p");
    empty.textContent = "Your cart is empty. Add a product to continue.";
    cartItems.append(empty);
  }

  cart.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "cart-row";
    const label = document.createElement("span");
    label.textContent = item.name + " × " + item.quantity;
    const price = document.createElement("strong");
    price.textContent = "₹" + (item.price * item.quantity).toFixed(2);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      cart.splice(index, 1);
      renderCart();
    });
    row.append(label, price, remove);
    cartItems.append(row);
  });

  checkoutTotal.textContent = "₹" + total().toFixed(2);
  placeOrderButton.disabled = !cart.length;
}

grid.addEventListener("click", event => {
  if (!event.target.matches(".add-button")) return;
  const card = event.target.closest(".product-card");
  const name = card.dataset.productName || card.querySelector("h3")?.textContent.trim() || "Product";
  const price = Number(card.dataset.productPrice) || 0;
  const existing = cart.find(item => item.name === name);
  if (existing) existing.quantity += 1;
  else cart.push({ name, price, quantity: 1 });
  event.target.textContent = "Added";
  renderCart();
});

cartButton.addEventListener("click", () => {
  checkoutPanel.hidden = !checkoutPanel.hidden;
  if (!checkoutPanel.hidden) checkoutPanel.scrollIntoView({ behavior: "smooth", block: "start" });
});

onAuthStateChanged(auth, async user => {
  checkoutStatus.textContent = user ? "" : "Please sign in before placing a demo order.";
  if (!user) return;
  try {
    const profile = await getDoc(doc(db, "users", user.uid));
    const role = profile.exists() ? String(profile.data().role || "").trim().toLowerCase() : "";
    if (role === "seller") await loadSellerProducts();
  } catch (error) {
    console.warn("Seller products could not be loaded:", error);
  }
});

checkoutForm.addEventListener("submit", async event => {
  event.preventDefault();
  const user = auth.currentUser;
  if (!user) {
    checkoutStatus.textContent = "Please sign in to place your order.";
    return;
  }
  if (!cart.length) {
    checkoutStatus.textContent = "Your cart is empty.";
    return;
  }

  const customerName = document.getElementById("checkout-name").value.trim();
  const phone = document.getElementById("checkout-phone").value.trim();
  const address = document.getElementById("checkout-address").value.trim();
  if (!customerName || !phone || address.length < 10) {
    checkoutStatus.textContent = "Please complete all delivery details.";
    return;
  }

  placeOrderButton.disabled = true;
  checkoutStatus.textContent = "Saving your demo order...";
  try {
    const productName = cart.map(item => item.name + " × " + item.quantity).join(", ");
    await addDoc(collection(db, "orders"), {
      userId: user.uid,
      productName,
      totalAmount: total(),
      status: "Pending",
      createdAt: serverTimestamp(),
      customerName,
      phone,
      address,
      itemsCount: cart.reduce((sum, item) => sum + item.quantity, 0)
    });
    cart.splice(0, cart.length);
    renderCart();
    checkoutForm.reset();
    checkoutStatus.textContent = "Demo order saved. Open My Orders to view it.";
    document.getElementById("customer-dashboard").scrollIntoView({ behavior: "smooth", block: "start" });
    window.dispatchEvent(new CustomEvent("sammart-order-created"));
  } catch (error) {
    console.error("Order creation failed:", error);
    checkoutStatus.textContent = error.code === "permission-denied"
      ? "Firestore rules need the secure order-create permission before orders can be saved."
      : "Could not save the order. Please check Firestore setup and try again.";
  } finally {
    placeOrderButton.disabled = !cart.length;
  }
});

searchForm.addEventListener("submit", event => {
  event.preventDefault();
  const term = searchInput.value.trim().toLowerCase();
  const cards = [...grid.querySelectorAll(".product-card")];
  let visible = 0;
  cards.forEach(card => {
    const match = card.textContent.toLowerCase().includes(term);
    card.hidden = !!term && !match;
    if (match) visible += 1;
  });
  document.getElementById("result-count").textContent = term ? visible + " result(s)" : "Sample products";
});

renderCart();
