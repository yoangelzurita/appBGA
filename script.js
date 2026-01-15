// =========================================================
// CONFIGURACIÓN FIREBASE (TUS LLAVES)
// =========================================================
const firebaseConfig = {
  apiKey: "AIzaSyA8YYFSKHwtWbtUxbQvd2L0...", // <--- ¡ASEGÚRATE DE USAR TU LLAVE COMPLETA AQUÍ!
  authDomain: "gestionbga-efd8c.firebaseapp.com",
  projectId: "gestionbga-efd8c",
  storageBucket: "gestionbga-efd8c.appspot.com",
  messagingSenderId: "220475538902",
  appId: "1:220475538902:web:f6a605e1c5f3e79e6027e0"
};

// Inicializar Firebase
firebase.initializeApp(firebaseConfig);
const database = firebase.database();

// Nombres de las "Tablas" en Firebase
const DB_PRODUCTS = 'products';
const DB_RATE = 'exchangeRate';
const DB_DEBTORS = 'debtors';

// CONFIGURACIÓN Y ESTADO
let products = [];
let debtors = [];
let currentRate = 40.00; // Valor por defecto
let cart = {};
let html5QrcodeScanner = null;
let isScanning = false;
let scanMode = null;
let currentDebtorId = null;
const DEFAULT_IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%23ddd'/%3E%3Ctext x='50' y='50' font-family='sans-serif' font-size='20' text-anchor='middle' alignment-baseline='middle' fill='%23888'%3EIMG%3C/text%3E%3C/svg%3E";

// Credenciales Fijas (se pueden cambiar, pero no se muestran en el HTML)
const ADMIN_USER = 'adminBGA';
const ADMIN_PASS = 'adminBGA123';

// Variable para controlar el estado de la sesión
let isAuthenticated = false;

// =========================================================
// FUNCIÓN DE LOGIN
// =========================================================
function handleLogin(e) {
    e.preventDefault();
    const user = document.getElementById('loginUser').value;
    const pass = document.getElementById('loginPass').value;
    const errorMsg = document.getElementById('loginError');

    if (user === ADMIN_USER && pass === ADMIN_PASS) {
        isAuthenticated = true;
        // Guardamos el estado de login en sessionStorage para mantener la sesión
        sessionStorage.setItem('loggedIn', 'true');
        errorMsg.style.display = 'none';
        document.getElementById('loginScreen').classList.add('hidden');
        // Inicializar la app después del login
        initApp(); 
    } else {
        errorMsg.style.display = 'block';
        showToast("Acceso denegado ❌");
    }
}

// =========================================================
// FUNCIÓN DE INICIO Y ESCHADORES DE FIREBASE
// =========================================================
function initApp() {
    console.log("App iniciada con Firebase Realtime");
    
    // Cargar Tasa de Cambio (ESCUCHADOR EN TIEMPO REAL)
    database.ref(DB_RATE).on('value', (snapshot) => {
        const val = snapshot.val();
        if (val !== null) {
            currentRate = parseFloat(val);
            document.getElementById('exchangeRate').value = currentRate.toFixed(2);
            // Renderizamos todo para que los precios se actualicen
            renderProducts(); renderCart(); renderDebtors(); calculateBsPrice();
        }
    });

    // Cargar Productos (ESCUCHADOR EN TIEMPO REAL)
    database.ref(DB_PRODUCTS).on('value', (snapshot) => {
        const val = snapshot.val();
        products = [];
        if (val) {
            // Firebase usa IDs de claves (firebaseKey), convertimos a array
            products = Object.keys(val).map(key => ({ 
                firebaseKey: key, 
                ...val[key] 
            }));
        }
        renderProducts();
        renderStockList();
    });
    
    // Cargar Deudas (ESCUCHADOR EN TIEMPO REAL)
    database.ref(DB_DEBTORS).on('value', (snapshot) => {
        const val = snapshot.val();
        debtors = [];
        if (val) {
            // Firebase usa IDs de claves, convertimos a array
            debtors = Object.keys(val).map(key => ({ 
                firebaseKey: key, 
                ...val[key] 
            }));
        }
        renderDebtors();
    });

    document.getElementById('searchInput').addEventListener('keyup', (e) => renderProducts(e.target.value));
    showSection('catalog');
}

document.addEventListener('DOMContentLoaded', () => {
    // Verificar si la sesión ya está iniciada
    if (sessionStorage.getItem('loggedIn') === 'true') {
        isAuthenticated = true;
        document.getElementById('loginScreen').classList.add('hidden');
        initApp();
    } else {
        // Mostrar la pantalla de login si no hay sesión
        document.getElementById('loginScreen').classList.remove('hidden');
    }
});

// =========================================================
// FUNCIONES DE GUARDADO EN FIREBASE (CRUD)
// =========================================================

function updateRate(val) {
    currentRate = parseFloat(val) || 40.00;
    // Guardar en la base de datos
    database.ref(DB_RATE).set(currentRate)
        .then(() => showToast("Tasa actualizada en tiempo real ✅"))
        .catch(err => showToast("Error al guardar tasa: " + err.message));
}

// --- PRODUCTOS ---

function saveProduct(e) {
    e.preventDefault();
    const id = document.getElementById('prodId').value;
    const code = document.getElementById('prodCode').value.trim();
    const name = document.getElementById('prodName').value;
    const price = parseFloat(document.getElementById('prodPrice').value);
    const stock = parseInt(document.getElementById('prodStock').value) || 0;
    const img = document.getElementById('prodImgBase64').value;
    const firebaseKey = document.getElementById('prodFirebaseKey').value; // Clave para edición

    if(code && products.some(p => p.code === code && p.id != id)) {
        return showToast("⚠️ Código ya existe");
    }

    // Usamos Date.now() para un ID único interno, pero la clave de Firebase es la importante.
    const pObj = { id: id ? parseInt(id) : Date.now(), code, name, priceUSD: price, stock, image: img };

    closeModal('productModal');

    if (firebaseKey) {
        // EDITAR: usamos la llave de Firebase
        database.ref(`${DB_PRODUCTS}/${firebaseKey}`).update(pObj)
            .then(() => showToast("Producto actualizado en tiempo real ✅"))
            .catch(err => showToast("Error al editar: " + err.message));
    } else {
        // NUEVO: Firebase crea la llave con .push()
        database.ref(DB_PRODUCTS).push(pObj)
            .then(() => showToast("Nuevo producto guardado en tiempo real ✅"))
            .catch(err => showToast("Error al guardar: " + err.message));
    }
}

function deleteProduct(id) {
    const p = products.find(x => x.id === id);
    if(!p) return;

    openConfirmationModal("Eliminar", `¿Borrar "${p.name}"?`, () => {
        // Eliminamos usando la firebaseKey
        database.ref(`${DB_PRODUCTS}/${p.firebaseKey}`).remove()
            .then(() => showToast("Eliminado en tiempo real 🗑️"))
            .catch(err => showToast("Error al eliminar: " + err.message));
    });
}

// --- STOCK ---
function updateStock(id, delta) {
    const p = products.find(x => x.id === id);
    if(p) {
        const newStock = Math.max(0, p.stock + delta);
        database.ref(`${DB_PRODUCTS}/${p.firebaseKey}/stock`).set(newStock)
            .catch(err => showToast("Error al actualizar stock: " + err.message));
    }
    // No necesitamos renderizar aquí, el 'on.value' de Firebase lo hace automáticamente.
}

function setStock(id, val) {
    const p = products.find(x => x.id === id);
    if(p) {
        const newVal = parseInt(val);
        const finalStock = isNaN(newVal) ? 0 : Math.max(0, newVal);
        database.ref(`${DB_PRODUCTS}/${p.firebaseKey}/stock`).set(finalStock)
            .catch(err => showToast("Error al establecer stock: " + err.message));
    }
    // No necesitamos renderizar aquí.
}

// --- VENTA (CHECKOUT) ---
function checkoutConfirmed() {
    let updates = {};
    let success = true;

    // 1. Verificar y preparar deducción de stock
    Object.keys(cart).forEach(k => {
        const id = parseInt(k);
        const qty = cart[k];
        const p = products.find(x => x.id === id);
        
        if (p) {
            if (p.stock < qty) {
                success = false;
                showToast(`ERROR: Stock insuficiente para ${p.name}`);
                return;
            }
            const newStock = Math.max(0, p.stock - qty);
            // Preparamos la actualización de stock
            updates[`/${DB_PRODUCTS}/${p.firebaseKey}/stock`] = newStock;
        }
    });

    // 2. Si es exitoso, aplicar todas las actualizaciones de stock en un solo lote (atomic update)
    if (success) {
        database.ref().update(updates)
            .then(() => {
                cart = {};
                closeModal('cartModal');
                showToast("Venta Confirmada y Stock Actualizado ✅");
            })
            .catch(err => showToast("Error al confirmar venta: " + err.message));
    }
}

// --- DEUDAS ---
function saveDebtor(e) {
    e.preventDefault();
    const name = document.getElementById('debtorName').value;
    const dObj = { id: Date.now(), name, items: {} }; // id numérico se mantiene
    
    closeModal('debtorModal');
    // Firebase crea la clave con .push()
    database.ref(DB_DEBTORS).push(dObj)
        .then(() => showToast("Nuevo deudor guardado ✅"))
        .catch(err => showToast("Error al guardar deudor: " + err.message));
}

function deleteDebtor(id) {
    const d = debtors.find(x => x.id === id);
    if(!d) return;

    openConfirmationModal("Borrar Deuda", "¿Estás seguro de ELIMINAR esta deuda?", () => {
        database.ref(`${DB_DEBTORS}/${d.firebaseKey}`).remove()
            .then(() => showToast("Deudor eliminado 🗑️"))
            .catch(err => showToast("Error al eliminar deudor: " + err.message));
    });
}

function updateDebt(did, pid, chg) {
    const d = debtors.find(x => x.id === did);
    
    if(!d) return;

    const currentDebtQty = d.items[pid] || 0;
    const newQ = currentDebtQty + chg;
    
    let updateItems = {};

    if (newQ <= 0) {
        // Eliminar el producto del array de items del deudor
        if (d.items[pid]) {
            updateItems = { [`items/${pid}`]: null };
        }
    } else {
        // Actualizar la cantidad
        updateItems = { [`items/${pid}`]: newQ };
    }

    database.ref(`${DB_DEBTORS}/${d.firebaseKey}`).update(updateItems)
        .catch(err => showToast("Error al actualizar deuda: " + err.message));
}

// --- FUNCIÓN LIQUIDAR DEUDA (Descuento de Stock) ---
function settleDebt(did) {
    const d = debtors.find(x => x.id === did);
    if (!d) return showToast("Deudor no encontrado.");

    let updates = {};
    let successfulDeduction = true;

    // 1. Verificar y preparar deducción de stock
    Object.keys(d.items).forEach(k => {
        const id = parseInt(k);
        const qty = d.items[k];
        const p = products.find(x => x.id === id);
        
        if (p) {
            if (p.stock < qty) {
                successfulDeduction = false;
                showToast(`ERROR: Stock insuficiente para ${p.name} (faltan ${qty - p.stock}). Deuda no liquidada.`);
                return;
            }
            const newStock = Math.max(0, p.stock - qty);
            updates[`/${DB_PRODUCTS}/${p.firebaseKey}/stock`] = newStock;
        }
    });

    // 2. Si la verificación fue exitosa, aplicar deducción y liquidar
    if (successfulDeduction) {
        // Añadir comando para eliminar el deudor
        updates[`/${DB_DEBTORS}/${d.firebaseKey}`] = null;

        // Actualización multi-ruta: descuenta stock Y elimina el deudor
        database.ref().update(updates)
            .then(() => showToast(`Deuda de ${d.name} liquidada y stock descontado ✅`))
            .catch(err => showToast("Error al liquidar deuda: " + err.message));
    }
}


// =========================================================
// LÓGICA DE VISTA (RENDERIZADO) - Adaptada para Firebase
// =========================================================

function showSection(id) {
    document.querySelectorAll('.content-section').forEach(s => s.classList.remove('active-section'));
    document.getElementById(id + 'Section').classList.add('active-section');
    
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    let btnId = 'navCatalog';
    if(id === 'debts') btnId = 'navDebts';
    if(id === 'stock') btnId = 'navStock';
    document.getElementById(btnId).classList.add('active');

    const title = id === 'catalog' ? 'Catálogo' : (id === 'debts' ? 'Deudas' : 'Inventario');
    document.getElementById('mainTitle').textContent = title;

    if(id === 'catalog') renderProducts(document.getElementById('searchInput').value);
    if(id === 'stock') renderStockList();
}

function calculateBsPrice() {
    const usd = parseFloat(document.getElementById('prodPrice').value) || 0;
    document.getElementById('displayBsPrice').textContent = (usd * currentRate).toFixed(2);
}

function openProductModal(id = null) {
    document.querySelector('#productModal form').reset();
    document.getElementById('prodId').value = '';
    document.getElementById('prodFirebaseKey').value = ''; // Nuevo campo
    document.getElementById('productModalTitle').textContent = 'Nuevo Producto';
    document.getElementById('previewImg').style.display = 'none';
    document.getElementById('prodImgBase64').value = '';
    document.getElementById('displayBsPrice').textContent = '0.00';

    if(id) {
        const p = products.find(x => x.id === id);
        if(p) {
            document.getElementById('productModalTitle').textContent = 'Editar Producto';
            document.getElementById('prodId').value = p.id;
            document.getElementById('prodFirebaseKey').value = p.firebaseKey; // Guardamos la llave de Firebase
            document.getElementById('prodCode').value = p.code || '';
            document.getElementById('prodName').value = p.name;
            document.getElementById('prodPrice').value = p.priceUSD;
            document.getElementById('prodStock').value = p.stock || 0;
            document.getElementById('prodImgBase64').value = p.image || '';
            if(p.image) {
                document.getElementById('previewImg').src = p.image;
                document.getElementById('previewImg').style.display = 'block';
            }
            calculateBsPrice();
        }
    }
    openModal('productModal');
}

function renderProducts(filter = '') {
    const list = document.getElementById('productList');
    list.innerHTML = '';
    const term = filter.toLowerCase();
    const visible = products.filter(p => p.name.toLowerCase().includes(term) || (p.code && p.code.toLowerCase().includes(term)));
    
    document.getElementById('emptyState').style.display = visible.length ? 'none' : 'block';

    visible.forEach(p => {
        const bs = (p.priceUSD * currentRate).toFixed(2);
        const cartQty = cart[p.id] || 0;
        const available = p.stock - cartQty;
        
        const img = p.image || DEFAULT_IMG;

        let stockClass = 'stock-display';
        if(available <= 0) stockClass += ' out';
        else if(available < 3) stockClass += ' low';

        list.innerHTML += `
        <div class="card">
            <div class="card-img-container">
                <img src="${img}" class="card-img">
                <div class="card-actions-top">
                    <button class="action-btn delete-btn" onclick="deleteProduct(${p.id})"><span class="material-icons" style="font-size:18px">delete</span></button>
                </div>
                ${cartQty > 0 ? `<div class="cart-indicator">${cartQty}</div>` : ''}
            </div>
            <div class="card-content">
                <div>
                    <div class="card-title">${p.name}</div>
                    ${p.code ? `<div class="card-code">${p.code}</div>` : ''}
                    <span class="${stockClass}">Disponibles: ${available}</span>
                    <div class="price-box">
                        <div class="price-usd">$${p.priceUSD.toFixed(2)}</div>
                        <div class="price-bs">Bs. ${bs}</div>
                    </div>
              </div>
                <div class="product-actions-group">
                    <button class="btn-edit-product" onclick="openProductModal(${p.id})"><span class="material-icons" style="font-size:16px">edit</span> Editar</button>
                    <button class="btn-add-to-cart" onclick="addToCart(${p.id})" ${available <= 0 ? 'disabled' : ''}>
                        ${available <= 0 ? 'Agotado' : '🛒 Añadir'}
                    </button>
                </div>
            </div>
        </div>`;
    });
}

function renderStockList() {
    const list = document.getElementById('stockList');
    list.innerHTML = '';
    products.forEach(p => {
        const img = p.image || DEFAULT_IMG;
        list.innerHTML += `
        <div class="stock-item">
            <img src="${img}" class="stock-img"> <div class="stock-info">
                <span class="stock-name">${p.name}</span>
                <span style="font-size:0.8rem; color:#666">Cod: ${p.code || '-'}</span>
            </div>
            <div class="stock-controls">
                <button class="btn-stock-adj btn-minus" onclick="updateStock(${p.id}, -1)">-</button>
                <input type="number" class="stock-input" value="${p.stock}" onchange="setStock(${p.id}, this.value)">
                <button class="btn-stock-adj btn-plus" onclick="updateStock(${p.id}, 1)">+</button>
            </div>
        </div>`;
    });
}

// --- CARRITO (VENTA INMEDIATA) ---
function addToCart(id) {
    const p = products.find(x => x.id === id);
    const currentQty = cart[id] || 0;
    // La disponibilidad se basa en el stock actual menos lo que está en el carrito
    const available = p.stock - currentQty; 

    if(available > 0) {
        cart[id] = currentQty + 1;
        renderProducts(document.getElementById('searchInput').value);
        showToast("Añadido al carrito");
    } else {
        showToast("Stock insuficiente");
    }
}

function renderCart() {
    const div = document.getElementById('cartItems');
    let total = 0;
    let html = '';
    Object.keys(cart).forEach(k => {
        const id = parseInt(k);
        const p = products.find(x => x.id === id);
        if(p) {
            const sub = p.priceUSD * cart[k];
            total += sub;
            html += `<div class="cart-item"><span>${cart[k]}x ${p.name}</span><span class="cart-price">$${sub.toFixed(2)}</span></div>`;
        }
    });
    div.innerHTML = html || '<p style="text-align:center;color:#888;">Vacío</p>';
    document.getElementById('cartTotalUSD').textContent = `$${total.toFixed(2)}`;
    document.getElementById('cartTotalBS').textContent = `Bs. ${(total * currentRate).toFixed(2)}`;
}

function openCartModal() { renderCart(); openModal('cartModal'); }
function clearCart() { cart = {}; closeModal('cartModal'); renderProducts(); }


// --- DEUDAS (RENDERIZADO) ---
function renderDebtors() {
    const div = document.getElementById('debtorsList');
    div.innerHTML = '';
    document.getElementById('emptyDebts').style.display = debtors.length ? 'none' : 'block';

    debtors.forEach(d => {
        let total = 0;
        let itemsHtml = '';
        Object.keys(d.items).forEach(k => {
            const pid = parseInt(k);
            const p = products.find(x => x.id === pid);
            if(p) {
                const sum = p.priceUSD * d.items[k];
                total += sum;
                itemsHtml += `<div class="debt-item-row"><span>${d.items[k]}x ${p.name}</span><span>$${sum.toFixed(2)}</span></div>`;
            }
        });

        div.innerHTML += `
        <div class="debtor-card">
            <div class="debtor-header">
                <div class="debtor-name-group"><span>${d.name}</span></div>
                <div class="debtor-actions">
                    <button onclick="openDebtItemsModal(${d.id})"><span class="material-icons" style="font-size:16px">add_shopping_cart</span></button>
                    <button class="btn-pay-debt" onclick="openConfirmationModal('Pagar Cuenta', '¿Confirmas que la deuda de ${d.name} ha sido PAGADA? Esto descontará los productos del stock.', () => settleDebt(${d.id}))">
                        <span class="material-icons" style="font-size:18px">check_circle</span>PAGADA
                    </button>
                    <button onclick="deleteDebtor(${d.id})"><span class="material-icons" style="font-size:16px">delete</span></button>
                </div>
            </div>
            <div class="debtor-list-content">${itemsHtml || '<small style="color:#999">Sin items</small>'}</div>
            <div class="cart-summary" style="padding:10px 15px">
                <div class="cart-total-row"><span>Total:</span><span>$${total.toFixed(2)}</span></div>
                <div class="cart-total-row"><span class="total-bs-final">Bs:</span><span class="total-bs-final">Bs. ${(total*currentRate).toFixed(2)}</span></div>
            </div>
        </div>`;
    });
}

function openDebtItemsModal(did) {
    currentDebtorId = did;
    const d = debtors.find(x => x.id === did);
    document.getElementById('currentDebtorName').textContent = d.name;
    const div = document.getElementById('debtItemsContent');
    div.innerHTML = '';
    
    products.forEach(p => {
        const qty = d.items[p.id] || 0;
        const fallback = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23ddd'/%3E%3C/svg%3E";
        const img = p.image || fallback;

        div.innerHTML += `
        <div class="product-list-item">
            <div class="product-info-group">
                <img src="${img}" class="debt-item-img">
                <div class="product-info">${p.name}<br><small>Stock Actual: ${p.stock}</small></div>
            </div>
            <div class="item-quantity-controls">
                <button onclick="updateDebt(${did}, ${p.id}, -1)">-</button>
                <span id="dqty-${did}-${p.id}">${qty}</span>
                <button onclick="updateDebt(${did}, ${p.id}, 1)">+</button>
            </div>
        </div>`;
    });
    openModal('debtItemsModal');
}

// --- UTILS --- (Mantenidas)
function handleImage(input) {
    if(input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const img = new Image();
            img.src = e.target.result;
            img.onload = function() {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const scale = 400 / img.width;
                canvas.width = 400; canvas.height = img.height * scale;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                document.getElementById('previewImg').src = canvas.toDataURL('image/jpeg', 0.6);
                document.getElementById('previewImg').style.display = 'block';
                document.getElementById('prodImgBase64').value = canvas.toDataURL('image/jpeg', 0.6);
            }
        }
        reader.readAsDataURL(input.files[0]);
    }
}

// MODALES
function openModal(id) { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }
function openConfirmationModal(t, m, cb, arg) {
    document.getElementById('confirmTitle').textContent = t;
    document.getElementById('confirmMessage').textContent = m;
    const btn = document.getElementById('confirmActionBtn');
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    newBtn.onclick = () => { closeModal('confirmationModal'); arg !== undefined ? cb(arg) : cb(); };
    openModal('confirmationModal');
}

// SCANNER
function startScanner(mode) {
    scanMode = mode;
    openModal('scannerModal');
    document.getElementById('httpsError').style.display = 'none';
    if(isScanning) return;

    if(location.protocol !== 'https:' && location.hostname !== 'localhost') {
        document.getElementById('httpsError').style.display = 'block';
        return;
    }
    if(typeof Html5Qrcode === 'undefined') return showToast("Librería QR no cargada");

    if(!html5QrcodeScanner) html5QrcodeScanner = new Html5Qrcode("reader");
    
    html5QrcodeScanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 250 }, onScanSuccess)
    .catch(err => { console.error(err); document.getElementById('httpsError').style.display = 'block'; });
    isScanning = true;
}
function stopScanner() {
    if(html5QrcodeScanner && isScanning) html5QrcodeScanner.stop().then(() => isScanning = false);
}
function onScanSuccess(txt) {
    closeModal('scannerModal'); stopScanner();
    if(scanMode === 'search') {
        document.getElementById('searchInput').value = txt;
        renderProducts(txt);
    } else {
        if(products.some(p => p.code === txt)) showToast("Producto ya existe");
        else document.getElementById('prodCode').value = txt;
    }
}

// TOAST (Notificaciones)
function showToast(message) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('show');
    }, 10);

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            container.removeChild(toast);
        }, 300);
    }, 3000);
}