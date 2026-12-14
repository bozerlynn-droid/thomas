import "../inventory.js";

(() => {
  const inventory = window.STORE_INVENTORY;
  const storageKey = "thomas-ecom-cart-v1";
  const shippingMethods = {
    standard: { label: "Standard Shipping", estimate: "3–5 business days", fee: 699 },
    express: { label: "Express Shipping", estimate: "2 business days", fee: 1999 },
    "next-day": { label: "Next-Day Shipping", estimate: "1 business day", fee: 3499 }
  };
  const freeShippingThreshold = 5000;
  const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const money = cents => new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD"
  }).format(cents / 100);
  const priceInCents = product => {
    const match = String(product.price || "").match(/^\s*\$?(\d+)(?:\.(\d{1,2}))?\s*$/);
    if (!match) return null;
    return Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
  };
  const productBySku = sku => inventory.find(product => product.sku === sku);
  const readCart = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (!Array.isArray(saved)) throw new TypeError("Saved cart data is not a list.");
      return saved.filter(line => {
        const product = productBySku(line.sku);
        return product && product.stock !== "out_of_stock" && priceInCents(product) !== null &&
          Number.isInteger(line.quantity) && line.quantity > 0;
      }).map(line => ({ sku: line.sku, quantity: Math.min(line.quantity, 99) }));
    } catch (error) {
      console.error("Unable to read the saved shopping cart.", error);
      return [];
    }
  };
  let cart = readCart();
  const persist = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(cart));
      window.dispatchEvent(new CustomEvent("store:cart-updated"));
      return true;
    } catch (error) {
      console.error("Unable to save the shopping cart in this browser.", error);
      window.dispatchEvent(new CustomEvent("store:cart-storage-error"));
      return false;
    }
  };
  const lines = () => cart.map(line => {
    const product = productBySku(line.sku);
    return product ? { product, quantity: line.quantity, unitPrice: priceInCents(product) } : null;
  }).filter(Boolean);
  const totals = (shippingMethod = "standard") => {
    const subtotal = lines().reduce((sum, line) => sum + (line.unitPrice || 0) * line.quantity, 0);
    const selectedShipping = shippingMethods[shippingMethod];
    if (!selectedShipping) throw new RangeError(`Unknown shipping method: ${shippingMethod}`);
    const shipping = subtotal === 0 ||
      (shippingMethod === "standard" && subtotal >= freeShippingThreshold)
      ? 0
      : selectedShipping.fee;
    return {
      subtotal,
      shipping,
      shippingMethod,
      shippingLabel: selectedShipping.label,
      total: subtotal + shipping
    };
  };
  const updateCount = () => {
    const count = cart.reduce((sum, line) => sum + line.quantity, 0);
    document.querySelectorAll("[data-cart-count]").forEach(node => {
      node.textContent = String(count);
      node.setAttribute("aria-label", `${count} ${count === 1 ? "item" : "items"} in cart`);
    });
  };
  const addToCart = sku => {
    const product = productBySku(sku);
    if (!product || product.stock === "out_of_stock" || priceInCents(product) === null) return false;
    const existing = cart.find(line => line.sku === sku);
    if (existing) existing.quantity = Math.min(existing.quantity + 1, 99);
    else cart.push({ sku, quantity: 1 });
    const saved = persist();
    renderCart();
    const announcement = document.querySelector("#cartAnnouncement");
    if (announcement) announcement.textContent = saved
      ? `${product.name} added to cart.`
      : `${product.name} added for this session, but this browser could not save the cart.`;
    return saved;
  };
  const setQuantity = (sku, quantity) => {
    const line = cart.find(item => item.sku === sku);
    if (!line) return;
    if (!Number.isInteger(quantity) || quantity <= 0) cart = cart.filter(item => item.sku !== sku);
    else line.quantity = Math.min(quantity, 99);
    persist();
    renderCart();
  };
  const removeFromCart = sku => {
    cart = cart.filter(line => line.sku !== sku);
    persist();
    renderCart();
  };
  const renderProducts = () => {
    const grid = document.querySelector("#products");
    if (!grid) return;
    const categories = { gadgets: "Smart gadgets", home: "Home essentials", fitness: "Fitness" };
    grid.innerHTML = inventory.map((product, index) => {
      const stock = product.stock === "out_of_stock" ? "out_of_stock" : "in_stock";
      const productPrice = priceInCents(product);
      const available = stock === "in_stock" && productPrice !== null;
      const specs = Array.isArray(product.specifications) ? product.specifications : [];
      const img = product.image
        ? `<img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.imageAlt || product.name)}" loading="lazy">`
        : `<div class="image-placeholder" role="img" aria-label="Product image unavailable">Product image</div>`;
      return `<article class="card" data-cat="${escapeHTML(product.category)}" data-stock="${stock}">
        <div class="product-img">${img}</div>
        <div class="card-body">
          <span class="tag">${escapeHTML(categories[product.category] || "Products")}</span>
          <h3>${escapeHTML(product.name)}</h3>
          <div class="product-info"><span>SKU: ${escapeHTML(product.sku)}</span>
            <strong>${productPrice === null ? "Price unavailable" : money(productPrice)}</strong>
            <span class="${stock === "in_stock" ? "stock-in" : "stock-out"}">${stock === "in_stock" ? "In stock" : "Out of stock"}</span>
          </div>
          <p>${escapeHTML(product.description)}</p>
          <ul class="spec-list">${specs.map(spec => `<li>${escapeHTML(spec)}</li>`).join("")}</ul>
          <div class="card-actions">
            <button class="primary add-to-cart" type="button" data-add-sku="${escapeHTML(product.sku)}" ${available ? "" : "disabled"}>
              ${available ? "Add to Cart" : stock === "out_of_stock" ? "Out of Stock" : "Unavailable"}
            </button>
            <button class="text-button" type="button" data-details-index="${index}">Details</button>
            <a class="text-button" href="/contact?sku=${encodeURIComponent(product.sku)}">Ask a question</a>
          </div>
        </div></article>`;
    }).join("");
    grid.querySelectorAll("[data-add-sku]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.addSku)));
    grid.querySelectorAll("[data-details-index]").forEach(button => button.addEventListener("click", () => showDetails(Number(button.dataset.detailsIndex))));
    document.querySelectorAll(".filter").forEach(button => button.addEventListener("click", () => {
      document.querySelectorAll(".filter").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      filterCards(button.dataset.filter || "all");
    }));
    document.querySelector("#search")?.addEventListener("input", () => {
      const active = document.querySelector(".filter.active");
      filterCards(active ? active.dataset.filter : "all");
    });
  };
  const filterCards = category => {
    const query = (document.querySelector("#search")?.value || "").toLowerCase();
    document.querySelectorAll(".card[data-cat]").forEach(card => {
      const categoryMatches = category === "all" || card.dataset.cat === category || card.dataset.stock === category;
      card.hidden = !categoryMatches || !card.innerText.toLowerCase().includes(query);
    });
  };
  const showDetails = index => {
    const product = inventory[index];
    const dialog = document.querySelector("#productDialog");
    if (!product || !dialog) return;
    const specs = (product.specifications || []).map(spec => `<li>${escapeHTML(spec)}</li>`).join("");
    const price = priceInCents(product);
    dialog.innerHTML = `<div class="dialog-panel">
      <button class="dialog-close" type="button" aria-label="Close product details">×</button>
      <img class="dialog-image" src="${escapeHTML(product.image)}" alt="${escapeHTML(product.imageAlt || product.name)}">
      <span class="tag">${escapeHTML(product.sku)}</span><h2>${escapeHTML(product.name)}</h2>
      <p>${escapeHTML(product.description)}</p><h3>Specifications</h3><ul>${specs}</ul>
      <strong>${price === null ? "Price unavailable" : money(price)}</strong>
      <p class="${product.stock === "out_of_stock" ? "stock-out" : "stock-in"}">${product.stock === "out_of_stock" ? "Out of stock" : "In stock"}</p>
      <button class="primary add-to-cart" type="button" data-dialog-add="${escapeHTML(product.sku)}" ${product.stock === "out_of_stock" || price === null ? "disabled" : ""}>Add to Cart</button>
      <a class="text-button" href="/contact?sku=${encodeURIComponent(product.sku)}">Ask a product question</a>
    </div>`;
    dialog.showModal();
    dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
    dialog.querySelector("[data-dialog-add]")?.addEventListener("click", () => {
      addToCart(product.sku);
      dialog.close();
    });
  };
  const renderCart = () => {
    updateCount();
    const container = document.querySelector("#cartItems");
    if (!container) return;
    const currentLines = lines();
    if (!currentLines.length) {
      container.innerHTML = `<div class="empty-state"><h2>Your cart is empty</h2><p>Browse the catalogue to add an in-stock item.</p><a class="primary" href="/#shop">Shop products</a></div>`;
    } else {
      container.innerHTML = currentLines.map(({ product, quantity, unitPrice }) => `<article class="cart-line">
        <img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.imageAlt || product.name)}">
        <div class="cart-line-main"><span class="tag">${escapeHTML(product.sku)}</span><h2>${escapeHTML(product.name)}</h2>
          <p>${money(unitPrice)} each · ${escapeHTML(product.description)}</p>
          <label>Quantity <input type="number" min="1" max="99" value="${quantity}" inputmode="numeric" data-quantity-sku="${escapeHTML(product.sku)}"></label>
          <button type="button" class="text-button remove-item" data-remove-sku="${escapeHTML(product.sku)}">Remove</button>
        </div><strong>${money(unitPrice * quantity)}</strong>
      </article>`).join("");
      container.querySelectorAll("[data-quantity-sku]").forEach(input => input.addEventListener("change", () => {
        const quantity = Number(input.value);
        if (!input.value.trim() || !Number.isInteger(quantity) || quantity < 1) {
          renderCart();
          return;
        }
        setQuantity(input.dataset.quantitySku, quantity);
      }));
      container.querySelectorAll("[data-remove-sku]").forEach(button => button.addEventListener("click", () => removeFromCart(button.dataset.removeSku)));
    }
    const amount = totals();
    const summary = document.querySelector("#cartTotals");
    if (summary) {
      summary.innerHTML = `<div class="summary-row"><span>Subtotal</span><strong>${money(amount.subtotal)}</strong></div>
        <div class="summary-row"><span>Standard shipping</span><strong>${amount.shipping ? money(amount.shipping) : "Free"}</strong></div>
        <div class="summary-row"><span>Tax</span><strong>Calculated at checkout</strong></div>
        <div class="summary-row summary-total"><span>Estimated total before tax</span><strong>${money(amount.total)}</strong></div>
        <p class="smallprint">${amount.subtotal >= freeShippingThreshold ? "Free standard shipping applied." : `Free standard shipping on merchandise orders of ${money(freeShippingThreshold)} or more.`} Estimated tax is finalized at checkout.</p>`;
    }
    document.querySelectorAll("[data-checkout-link]").forEach(link => {
      const available = currentLines.length > 0;
      link.setAttribute("aria-disabled", available ? "false" : "true");
      if (available) link.removeAttribute("tabindex");
      else link.setAttribute("tabindex", "-1");
      if (link.tagName === "BUTTON") link.disabled = !currentLines.length;
    });
  };
  const getOrderItems = () => lines().map(({ product, quantity, unitPrice }) => ({
    sku: product.sku, name: product.name, quantity, unitPrice: money(unitPrice)
  }));
  window.Store = {
    inventory, escapeHTML, getCart: () => cart.map(line => ({ ...line })),
    lines, totals, money, addToCart, setQuantity, removeFromCart,
    clearCart: () => { cart = []; persist(); renderCart(); },
    getOrderItems,
    shippingMethods,
    get freeShippingThreshold() { return freeShippingThreshold; }
  };
  document.querySelectorAll("[data-checkout-link]").forEach(link => {
    link.addEventListener("click", event => {
      if (!lines().length) event.preventDefault();
    });
  });
  renderProducts();
  renderCart();
  window.addEventListener("store:cart-updated", renderCart);
})();
