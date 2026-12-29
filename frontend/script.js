const BASE_URL = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? "http://localhost:3000"
  : "https://arabackend-s633.onrender.com";
const money = (value) =>
  value == null ? "Price pending" : "₹" + value.toLocaleString("en-IN");
const sameItem = (a, b) => a.name === b.name && a.size === b.size;
const isFragranceLine = (line) =>
  ["small", "big", "cones"].includes(
    products.find((p) => p.name === line.name)?.category,
  );
const itemLabel = (item) =>
  item.size ? `${item.name} · ${item.size}″` : item.name;
function restoreCart(lines) {
  const result = [];
  for (const line of lines) {
    const product = products.find((p) => p.name === line?.name);
    if (
      !product ||
      !Number.isSafeInteger(line.qty) ||
      line.qty < 1 ||
      result.some((item) => sameItem(item, line))
    )
      continue;
    if (
      product.sizes
        ? !product.sizes.includes(line.size)
        : line.size !== undefined
    )
      continue;
    result.push({
      name: product.name,
      price: product.price,
      size: line.size,
      qty: line.qty,
    });
  }
  return result;
}
const get = (id) => document.getElementById(id);
let products = initialProducts;
// Restore items added via the API even before the next catalog response arrives.
try {
  const cached = JSON.parse(localStorage.getItem("ara-products-v2"));
  if (
    Array.isArray(cached) &&
    cached.length &&
    cached.every(
      (p) =>
        typeof p?.name === "string" &&
        typeof p.image === "string" &&
        (p.category !== "idols" || Array.isArray(p.sizes)) &&
        (p.price === null || Number.isSafeInteger(p.price)),
    )
  )
    products = cached;
} catch {}
let cart = [];
let whatsappURL = "";
let processing = false;
// The previous API only supports the original fragrance products.
let catalogReady = false;
function payableItems() {
  return cart.filter((line) => {
    if (line.price == null) return false;
    if (catalogReady) return true;
    return isFragranceLine(line);
  });
}

function updateCheckout() {
  const payable = payableItems();
  const limited = payable.length !== cart.length;
  const notice = get("paymentNotice");
  const button = get("submitOrderBtn");
  notice.hidden = !limited;
  notice.textContent = limited
    ? "Only priced items are eligible for online payment. The other items will stay in your cart."
    : "";
  get("orderForm").hidden = limited && !payable.length;
  button.disabled = processing || !payable.length;
  if (!processing) {
    const amount = payable.reduce(
      (sum, item) => sum + item.price * item.qty,
      0,
    );
    button.textContent = limited
      ? "Pay " +
        money(amount) +
        (payable.every(isFragranceLine)
          ? " for fragrances only"
          : " for available items")
      : "Proceed to Pay";
  }
}

function quantity(product) {
  return cart.find((line) => sameItem(line, product))?.qty || 0;
}

function change(product, delta) {
  if (processing) return;
  const qty = quantity(product) + delta;
  if (
    !Number.isSafeInteger(qty) ||
    qty < 0 ||
    (product.price !== null && !Number.isSafeInteger(qty * product.price * 100))
  )
    return;
  const line = cart.find((item) => sameItem(item, product));
  if (!qty) cart = cart.filter((item) => item !== line);
  else if (line) line.qty = qty;
  else
    cart.push({
      name: product.name,
      price: product.price,
      size: product.size,
      qty,
    });
  updateCartDisplay();
  get("announcement").textContent =
    itemLabel(product) +
    (qty ? ", quantity " + qty : " removed") +
    ". " +
    get("dock").querySelector("strong").textContent;
}

function controls(container, product) {
  const qty = quantity(product);
  const focused = container.contains(document.activeElement)
    ? document.activeElement.dataset.action
    : null;
  container.replaceChildren();
  function button(label, action, delta) {
    const btn = document.createElement("button");
    btn.textContent = label;
    btn.dataset.action = action;
    btn.setAttribute("aria-label", action + " " + itemLabel(product));
    btn.onclick = () => change(product, delta);
    container.append(btn);
    return btn;
  }
  if (qty) {
    button("−", qty === 1 ? "Remove" : "Decrease", -1);
    container.append(String(qty));
    button("+", "Increase", 1);
  } else {
    const add = button("Add to cart", "Add", 1);
    add.title = "Add to cart";
    add.innerHTML =
      '<svg aria-hidden="true"><use href="#bag"/></svg><span>Add to cart</span>';
  }
  if (focused)
    (
      container.querySelector('[data-action="' + focused + '"]') ||
      (focused === "Add" ? container.lastChild : container.firstChild)
    ).focus({ preventScroll: true });
}

function refreshControls(card, product) {
  const selector = card.querySelector("select");
  const actions = card.querySelector(".actions");
  const selected = selector?.value
    ? { ...product, size: Number(selector.value) }
    : product;
  controls(actions, selected);
  if (selector && !selector.value) {
    const add = actions.querySelector("button");
    add.disabled = true;
    add.title = "Select a size first";
  }
}

function initShelf(section) {
  section.append(get("shelf-controls").content.cloneNode(true));
  const list = section.querySelector("ul");
  const pages = section.querySelector(".pages");
  const [prev, next] = pages.querySelectorAll("button");
  const explore = section.querySelector(".explore");
  list.id = explore.getAttribute("aria-controls");
  const isFragrance = section.id === "fragrance";
  const label =
    section.getAttribute("aria-label") ||
    section.querySelector(".intro :is(h2,h3)").textContent;
  const scents = {
    small: "Small Box",
    big: "Big Box",
    sticks: "Incense Sticks",
  };
  const isStick = (p) => p.category === "big" || p.category === "small";
  function framePhoto(photo) {
    const frame = document.createElement("div");
    frame.className = "scent-photo";
    const backdrop = photo.cloneNode();
    backdrop.setAttribute("aria-hidden", "true");
    frame.append(backdrop, photo);
    return frame;
  }

  function fragranceMenu() {
    for (const [key, title] of Object.entries(scents)) {
      const li = document.createElement("li");
      const link = document.createElement("button");
      link.className = "fragrance-link";
      link.onclick = () => select(key);
      const image = document
        .querySelector('[data-target="' + key + '"] img')
        .cloneNode();
      const caption = document.createElement("span");
      caption.textContent = title;
      link.append(framePhoto(image), caption);
      li.append(link);
      list.append(li);
    }
  }
  let category = section.dataset.view;
  let expanded = false;
  const selectedHeights = new Map();
  function updatePages() {
    pages.hidden =
      expanded ||
      list.children.length < 2 ||
      list.scrollWidth <= list.clientWidth + 1;
    if (pages.hidden) return;
    const step = list.children[1].offsetLeft - list.children[0].offsetLeft;
    const visible = Math.max(1, Math.floor((list.clientWidth + 3) / step));
    const first =
      list.scrollLeft + list.clientWidth >= list.scrollWidth - 1
        ? list.children.length - visible
        : Math.min(
            list.children.length - visible,
            Math.round(list.scrollLeft / step),
          );
    prev.disabled = list.scrollLeft <= 1;
    next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
    const range =
      visible === 1 ? String(first + 1) : `${first + 1}–${first + visible}`;
    pages.querySelector("span").textContent =
      `${range} of ${list.children.length}`;
    const move = (direction) =>
      list.scrollBy({
        left: direction * step * Math.max(1, visible - 1),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
  }
  list.onkeydown = (event) => {
    if (pages.hidden || event.target !== list) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      (event.key === "ArrowLeft" ? prev : next).click();
    }
  };
  list.onscroll = updatePages;
  new ResizeObserver(updatePages).observe(list);
  function render() {
    section.classList.toggle("expanded", expanded);
    explore.setAttribute("aria-expanded", String(expanded));
    explore.textContent = expanded ? "Show Less" : "Explore All";
    list.dataset.categoryView = category;
    explore.setAttribute("aria-label", explore.textContent + " " + label);
    const title = scents[category] || label;
    list.setAttribute("aria-label", title);
    prev.setAttribute("aria-label", "Previous products in " + title);
    next.setAttribute("aria-label", "Next products in " + title);
    list.replaceChildren();
    let items = products.filter((p) => p.category === category);
    if (isFragrance) {
      if (category === "all" && !expanded) fragranceMenu();
      if (category === "all" && expanded)
        items = products.filter((p) => isStick(p) || p.category === "cones");
      if (category === "sticks") items = products.filter(isStick);
      section.querySelector(".intro p").textContent =
        scents[category] || "Sacred scents for a serene ambience";
    }
    for (const product of items) {
      const card = get("card").content.firstElementChild.cloneNode(true);
      const photo = card.querySelector("img");
      photo.src = "images/" + product.image;
      if (isFragrance) card.prepend(framePhoto(photo));
      const heading = card.querySelector("h3");
      heading.textContent = product.name;
      if (product.sizes) {
        const size = document.createElement("select");
        size.setAttribute("aria-label", "Size for " + product.name);
        size.add(new Option("Select size", ""));
        for (const height of product.sizes)
          size.add(new Option(height + "″", height));
        const selected = selectedHeights.get(product.name);
        if (product.sizes.includes(selected)) size.value = String(selected);
        size.onchange = () => {
          selectedHeights.set(product.name, Number(size.value));
          refreshControls(card, product);
        };
        heading.after(size);
      }
      card.querySelector("strong").textContent = money(product.price);
      card.dataset.name = product.name;
      refreshControls(card, product);
      list.append(card);
    }
    list.parentElement.querySelector(".empty").hidden = !!list.children.length;
    list.scrollLeft = 0;
    updatePages();
    get("announcement").textContent =
      title +
      ", " +
      list.children.length +
      (isFragrance && !expanded && category === "all"
        ? " sections"
        : " products");
  }
  function select(key) {
    category = key;
    expanded = false;
    render();
    list.focus({ preventScroll: true });
    section.scrollIntoView({ block: "start" });
  }
  explore.onclick = () => {
    expanded = !expanded;
    category = section.dataset.view;
    render();
    section.scrollIntoView({ block: "start" });
  };
  for (const shortcut of document.querySelectorAll(".shortcuts button")) {
    const key = shortcut.dataset.target;
    if (key === category || (isFragrance && scents[key])) {
      shortcut.setAttribute("aria-controls", list.id);
      shortcut.onclick = () => select(key);
    }
  }
  render();
  return render;
}

function showDock() {
  const viewingOrder =
    get("order").getBoundingClientRect().top < window.innerHeight * 0.25;
  get("dock").hidden = !cart.length || viewingOrder;
}
// Keep the count visible while shopping, even when checkout is partly on screen.
window.addEventListener("scroll", showDock, { passive: true });
window.addEventListener("resize", showDock);
new ResizeObserver(showDock).observe(get("shop"));

function updateCartDisplay() {
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
  const pending = cart.some((item) => item.price == null);
  const priced = cart.filter((item) => item.price != null);
  const total = priced.length
    ? priced.reduce((sum, item) => sum + item.price * item.qty, 0)
    : null;
  document.body.classList.toggle("has-cart", !!count);
  get("count").textContent = count;
  const thumbs = get("dock").querySelector(".thumbs");
  thumbs.replaceChildren();
  for (const item of cart.slice(-3)) {
    const img = new Image();
    img.alt = "";
    img.src = "images/" + products.find((p) => p.name === item.name).image;
    thumbs.append(img);
  }
  get("dock").querySelector("strong").textContent =
    count +
    (count === 1 ? " item" : " items") +
    " · " +
    (pending && total !== null ? money(total) + " priced" : money(total));
  showDock();
  updateCheckout();
  get("cartTotalDisplay").style.display = count ? "block" : "none";
  get("cartTotalDisplay").textContent =
    total === null
      ? "Price pending"
      : (pending ? "Priced items  " : "Subtotal  ") + money(total);
  document.querySelectorAll(".rows li[data-name]").forEach((card) => {
    refreshControls(
      card,
      products.find((p) => p.name === card.dataset.name),
    );
  });
  const list = get("cartItemsList");
  const focused = list.contains(document.activeElement);
  const index = [...list.children].indexOf(
    document.activeElement.closest("li"),
  );
  const action = document.activeElement.dataset.action;
  list.replaceChildren();
  if (!count) {
    const empty = document.createElement("li");
    empty.innerHTML =
      'Your cart is empty. <a href="#shop">Explore collection →</a>';
    list.append(empty);
  }
  for (const line of cart) {
    const product = products.find((p) => p.name === line.name);
    const li = document.createElement("li");
    li.innerHTML =
      '<img alt=""><div><b></b><p></p></div><div class="actions"></div><button class="remove">×</button>';
    li.querySelector("img").src = "images/" + product.image;
    li.querySelector("b").textContent = itemLabel(line);
    li.querySelector("p").textContent = money(
      line.price == null ? null : line.price * line.qty,
    );
    controls(li.querySelector(".actions"), line);
    const remove = li.querySelector(".remove");
    remove.setAttribute("aria-label", "Remove all " + itemLabel(line));
    remove.onclick = () => change(line, -line.qty);
    list.append(li);
  }
  if (focused) {
    const row = list.children[Math.min(index, list.children.length - 1)];
    (
      row.querySelector('[data-action="' + action + '"]') ||
      row.querySelector("button,a")
    ).focus({ preventScroll: true });
  }
  try {
    localStorage.setItem("ara-cart", JSON.stringify(cart));
  } catch {}
}

const refreshShelves = [...document.querySelectorAll(".shelf")].map(initShelf);
try {
  const saved = JSON.parse(localStorage.getItem("ara-cart"));
  if (Array.isArray(saved)) cart = restoreCart(saved);
} catch {}
updateCartDisplay();

function loadCatalog() {
  return fetch(BASE_URL + "/api/products")
    .then(async (response) => {
      if (!response.ok) throw new Error("Catalog unavailable");
      const latest = await response.json();
      if (
        !Array.isArray(latest) ||
        !latest.length ||
        latest.some((p) => p.category === "idols" && !Array.isArray(p.sizes))
      )
        throw new Error("Outdated catalog");
      if (processing) {
        setTimeout(loadCatalog, 5000);
        return;
      }
      catalogReady = true;
      if (JSON.stringify(latest) === JSON.stringify(products)) {
        updateCartDisplay();
        return;
      }
      products = latest;
      try {
        localStorage.setItem("ara-products-v2", JSON.stringify(products));
      } catch {}
      cart = restoreCart(cart);
      refreshShelves.forEach((refresh) => refresh());
      updateCartDisplay();
    })
    .catch((error) => {
      console.warn("Using bundled catalog", error);
      setTimeout(loadCatalog, 60000);
    });
}
loadCatalog();

function finishCheckout() {
  processing = false;
  updateCheckout();
}

// ===== ORDER FORM SUBMIT & RAZORPAY =====
document
  .getElementById("orderForm")
  .addEventListener("submit", async function (e) {
    e.preventDefault();

    if (cart.length === 0) {
      alert("Please add items to your cart first.");
      return;
    }

    const submitBtn = document.getElementById("submitOrderBtn");
    // Keep the same order lines through pricing, verification and confirmation.
    const orderItems = payableItems().map((item) => ({ ...item }));
    if (processing || !orderItems.length) return;
    if (typeof window.Razorpay !== "function") {
      alert(
        "Payment checkout hasn't loaded. Please refresh and try again. Your cart is saved.",
      );
      return;
    }
    processing = true;
    submitBtn.disabled = true;
    submitBtn.innerText = "Processing...";

    // GET VALUES
    let name = document.getElementById("name").value;
    let phone = document.getElementById("phone").value;

    let houseNo = document.getElementById("houseNo").value;
    let street1 = document.getElementById("street1").value;
    let street2 = document.getElementById("street2").value;
    let landmark = document.getElementById("landmark").value;
    let city = document.getElementById("city").value;
    let state = document.getElementById("state").value;
    let pincode = document.getElementById("pincode").value;

    let fullAddress = `${houseNo}, ${street1}, ${street2 ? street2 + ", " : ""}Landmark: ${landmark}, ${city}, ${state} - ${pincode}`;

    try {
      // 1. Create Order on Backend
      const response = await fetch(`${BASE_URL}/api/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cart: orderItems }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to create order");

      if (
        data.amount !==
        orderItems.reduce((sum, item) => sum + item.price * item.qty * 100, 0)
      ) {
        throw new Error("Prices changed. Please reload and review your cart.");
      }
      // 2. Open Razorpay Modal
      var options = {
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: "ARA by Space Design Studioz",
        description: "ARA collection",
        image: "images/top1.png",
        order_id: data.orderId,
        modal: { ondismiss: finishCheckout },
        handler: async function (rzp_response) {
          // 3. Verify Payment on Backend
          try {
            const verifyRes = await fetch(`${BASE_URL}/api/verify-payment`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: rzp_response.razorpay_order_id,
                razorpay_payment_id: rzp_response.razorpay_payment_id,
                razorpay_signature: rzp_response.razorpay_signature,
                customer: { name, phone, address: fullAddress },
                cart: orderItems,
                amount: data.amount,
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyRes.ok) {
              // Success!
              processOrderAfterPayment(
                name,
                phone,
                fullAddress,
                rzp_response.razorpay_payment_id,
                orderItems,
              );
            } else {
              alert("Payment verification failed: " + verifyData.error);
            }
          } catch (err) {
            alert("Error verifying payment.");
            console.error(err);
          } finally {
            finishCheckout();
          }
        },
        prefill: {
          name: name,
          contact: phone,
        },
        theme: {
          color: "#c47a2c",
        },
      };

      var rzp1 = new Razorpay(options);
      rzp1.on("payment.failed", function (response) {
        alert("Payment Failed: " + response.error.description);
      });
      rzp1.open();
    } catch (error) {
      alert("Error: " + error.message);
      finishCheckout();
    }
  });

function processOrderAfterPayment(
  name,
  phone,
  fullAddress,
  paymentId,
  orderItems,
) {
  // ===== WHATSAPP MESSAGE =====
  let totalAmount = 0;
  let cartItemsText = orderItems
    .map((item) => {
      totalAmount += item.price * item.qty;
      return `- ${itemLabel(item)} x ${item.qty} (₹${item.price * item.qty})`;
    })
    .join("\n");

  let message = `🛒 *New Order - ARA*\n\n*Payment Success! ID:* ${paymentId}\n\n*Customer Details:*\nName: ${name}\nPhone: ${phone}\nAddress: ${fullAddress}\n\n*Order Items:*\n${cartItemsText}\n\n*Total Amount:* ₹${totalAmount}`;

  let whatsappNumber = "917019268918";
  whatsappURL = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;

  // ===== SHOW POPUP =====
  document.getElementById("successPopup").style.display = "flex";

  // RESET FORM & CART
  document.getElementById("orderForm").reset();
  cart = cart.filter(
    (line) => !orderItems.some((paid) => sameItem(paid, line)),
  );
  updateCartDisplay();
}

// ===== POPUP BUTTON FUNCTION =====
function goToWhatsApp() {
  window.open(whatsappURL, "_blank");
  document.getElementById("successPopup").style.display = "none";
}

// ===== POLICY MODALS =====
function openPolicyModal(modalId) {
  document.getElementById(modalId).style.display = "flex";
}
function closePolicyModal(modalId) {
  document.getElementById(modalId).style.display = "none";
}
function closePolicyModalOutside(event, modalId) {
  if (event.target.id === modalId) {
    closePolicyModal(modalId);
  }
}
