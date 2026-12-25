// Ссылка на веб-приложение Google Apps Script:
const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbySA3OzHx28ROlJ3oXrSK00nqQQfBYd24SENwNQkrckUVxRTxSrH_CyY0qTYLAK82E/exec';

let selectedType = 'kaspi';
let selectedDate = 'all';
let transactions = JSON.parse(localStorage.getItem('kassa_data')) || [];
let pendingDeleteId = null;
let pendingClearAll = false;

const priceInput = document.getElementById('priceInput');
const btnKaspi = document.getElementById('btnKaspi');
const btnCash = document.getElementById('btnCash');
const dateFilter = document.getElementById('dateFilter');
const deleteModal = document.getElementById('deleteModal');
const modalTitle = deleteModal.querySelector('.modal-title');
const modalAmountText = document.getElementById('modalAmountText');
const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');

function getTodayDateStr() {
  return new Date().toLocaleDateString('ru-RU');
}

function sendToSheet(payload) {
  if (!GOOGLE_SCRIPT_URL || GOOGLE_SCRIPT_URL.includes('СИЗНИНГ_КОДИНГИЗ')) return;

  fetch(GOOGLE_SCRIPT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(err => console.error('Ошибка отправки в Google Sheets:', err));
}

function selectType(type) {
  selectedType = type;
  btnKaspi.className = 'type-btn' + (type === 'kaspi' ? ' active kaspi' : '');
  btnCash.className = 'type-btn' + (type === 'cash' ? ' active cash' : '');
  priceInput.focus();
}

function changeSelectedDate() {
  selectedDate = dateFilter.value;
  render();
}

function selectToday() {
  const today = getTodayDateStr();
  selectedDate = today;
  render();
  dateFilter.value = today;
}

priceInput.addEventListener('keydown', function (e) {
  if (e.key === 'Enter') {
    addTransaction();
  }
});

function addTransaction() {
  const value = parseFloat(priceInput.value);
  if (isNaN(value) || value <= 0) {
    priceInput.focus();
    return;
  }

  const now = new Date();
  const timeStr = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('ru-RU');

  const newItem = {
    id: Date.now(),
    type: selectedType,
    amount: value,
    time: timeStr,
    date: dateStr
  };

  transactions.unshift(newItem);

  if (selectedDate !== 'all' && selectedDate !== dateStr) {
    selectedDate = dateStr;
  }

  saveAndRender();

  sendToSheet({
    action: 'add',
    id: newItem.id,
    type: newItem.type === 'kaspi' ? 'Kaspi' : 'Наличие',
    amount: newItem.amount,
    time: newItem.time,
    date: newItem.date
  });

  priceInput.value = '';
  priceInput.focus();
}

function openDeleteModal(id) {
  const item = transactions.find(t => t.id === id);
  if (!item) return;

  pendingClearAll = false;
  pendingDeleteId = id;
  const label = item.type === 'kaspi' ? 'Kaspi' : 'Наличие';
  modalTitle.textContent = 'Удалить эту сумму?';
  modalAmountText.textContent = `${label} (${item.date || ''}): ${formatNumber(item.amount)}`;
  confirmDeleteBtn.textContent = 'Подтвердить';
  deleteModal.classList.add('active');
}

function clearAll() {
  const visibleItems = getFilteredTransactions();
  if (visibleItems.length === 0) return;

  pendingDeleteId = null;
  pendingClearAll = true;
  const visibleSum = visibleItems.reduce((sum, t) => sum + t.amount, 0);

  if (selectedDate === 'all') {
    modalTitle.textContent = 'Очистить все списки?';
    modalAmountText.textContent = `Общая сумма: ${formatNumber(visibleSum)}`;
  } else {
    modalTitle.textContent = `Очистить кассу за ${selectedDate}?`;
    modalAmountText.textContent = `Сумма за дату: ${formatNumber(visibleSum)}`;
  }

  confirmDeleteBtn.textContent = 'Подтвердить';
  deleteModal.classList.add('active');
}

function closeDeleteModal() {
  pendingDeleteId = null;
  pendingClearAll = false;
  deleteModal.classList.remove('active');
}

function handleOverlayClick(e) {
  if (e.target === deleteModal) closeDeleteModal();
}

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && deleteModal.classList.contains('active')) {
    closeDeleteModal();
  }
});

confirmDeleteBtn.addEventListener('click', function () {
  if (pendingClearAll) {
    if (selectedDate === 'all') {
      transactions = [];
      saveAndRender();
      sendToSheet({ action: 'clear' });
    } else {
      const idsToDelete = transactions
        .filter(t => (t.date || getTodayDateStr()) === selectedDate)
        .map(t => t.id);

      transactions = transactions.filter(t => (t.date || getTodayDateStr()) !== selectedDate);
      selectedDate = 'all';
      saveAndRender();

      idsToDelete.forEach(id => {
        sendToSheet({ action: 'delete', id });
      });
    }
    closeDeleteModal();
    return;
  }

  if (pendingDeleteId !== null) {
    const idToDelete = pendingDeleteId;
    transactions = transactions.filter(item => item.id !== idToDelete);
    saveAndRender();
    sendToSheet({ action: 'delete', id: idToDelete });
    closeDeleteModal();
  }
});

function getFilteredTransactions() {
  if (selectedDate === 'all') {
    return transactions;
  }
  return transactions.filter(t => (t.date || getTodayDateStr()) === selectedDate);
}

function updateDateOptions() {
  const uniqueDates = [...new Set(transactions.map(t => t.date || getTodayDateStr()))];

  uniqueDates.sort((a, b) => {
    const [da, ma, ya] = a.split('.').map(Number);
    const [db, mb, yb] = b.split('.').map(Number);
    return new Date(yb, mb - 1, db) - new Date(ya, ma - 1, da);
  });

  if (selectedDate !== 'all' && !uniqueDates.includes(selectedDate)) {
    selectedDate = 'all';
  }

  dateFilter.innerHTML =
    `<option value="all">Все даты</option>` +
    uniqueDates.map(d => `<option value="${d}">${d}</option>`).join('');

  dateFilter.value = selectedDate;
}

function formatNumber(num) {
  return num.toLocaleString('ru-RU');
}

function saveAndRender() {
  localStorage.setItem('kassa_data', JSON.stringify(transactions));
  render();
}

function render() {
  updateDateOptions();

  const filtered = getFilteredTransactions();
  const kaspiListEl = document.getElementById('kaspiList');
  const cashListEl = document.getElementById('cashList');
  const totalLabelEl = document.getElementById('totalLabel');

  const kaspiItems = filtered.filter(t => t.type === 'kaspi');
  const cashItems = filtered.filter(t => t.type === 'cash');

  const kaspiSum = kaspiItems.reduce((sum, t) => sum + t.amount, 0);
  const cashSum = cashItems.reduce((sum, t) => sum + t.amount, 0);
  const grandSum = kaspiSum + cashSum;

  const showDateBadge = selectedDate === 'all';

  kaspiListEl.innerHTML = kaspiItems.length === 0
    ? '<li class="empty-msg">Пока пусто</li>'
    : kaspiItems.map(item => `
      <li class="list-item" data-id="${item.id}">
        <div class="item-meta">
          <span>${formatNumber(item.amount)}</span>
          <span class="item-time">${showDateBadge && item.date ? item.date + ' · ' : ''}${item.time} · ID: ${item.id}</span>
        </div>
        <button class="delete-btn" onclick="openDeleteModal(${item.id})" title="Удалить">&times;</button>
      </li>
    `).join('');

  cashListEl.innerHTML = cashItems.length === 0
    ? '<li class="empty-msg">Пока пусто</li>'
    : cashItems.map(item => `
      <li class="list-item" data-id="${item.id}">
        <div class="item-meta">
          <span>${formatNumber(item.amount)}</span>
          <span class="item-time">${showDateBadge && item.date ? item.date + ' · ' : ''}${item.time} · ID: ${item.id}</span>
        </div>
        <button class="delete-btn" onclick="openDeleteModal(${item.id})" title="Удалить">&times;</button>
      </li>
    `).join('');

  totalLabelEl.textContent = selectedDate === 'all'
    ? 'Общая сумма (все даты)'
    : `Касса за ${selectedDate}`;

  document.getElementById('kaspiCount').textContent = kaspiItems.length;
  document.getElementById('cashCount').textContent = cashItems.length;
  document.getElementById('kaspiTotal').textContent = formatNumber(kaspiSum);
  document.getElementById('cashTotal').textContent = formatNumber(cashSum);
  document.getElementById('grandTotal').textContent = formatNumber(grandSum);
}

render();




























// let text = document.querySelector('#text')
// let addbir = document.querySelector('#addbir')
// let addikki = document.querySelector('#addikki')
// let list = document.querySelector('#list')
// let listt = document.querySelector('#listt')

// addbir.addEventListener('click', function(){
// 	let soz = text.value
// 	newSoz = document.createElement('div')
// 	newSoz.classList.add('task')
// 	newSoz.textContent = soz
// 	list.appendChild(newSoz)
// 	text.value = ""
// })

// addikki.addEventListener('click', function(){
// 	let sozbir = text.value
// 	newSozbir = document.createElement('div')
// 	newSozbir.classList.add('taskbir')
// 	newSozbir.textContent = sozbir
// 	listt.appendChild(newSozbir)
// 	text.value = ""
// })

























// let red = document.querySelector('#red')
// let yellow = document.querySelector('#yellow')
// let green = document.querySelector('#green')

// let btnr = document.querySelector('#btnr')
// let btny = document.querySelector('#btny')
// let btng = document.querySelector('#btng')

// btnr.addEventListener('click',function(){
// 	red.style.backgroundColor = 'red'
// 	yellow.style.backgroundColor = '#706012'
// 	green.style.backgroundColor = '#023d02'
// })
// btny.addEventListener('click',function(){
// 	red.style.backgroundColor = 'red'
// 	yellow.style.backgroundColor = 'yellow'
// 	green.style.backgroundColor = '#023d02'
// })
// btng.addEventListener('click',function(){
// 	red.style.backgroundColor = '#591713'
// 	yellow.style.backgroundColor = '#706012'
// 	green.style.backgroundColor = 'lime'
// })
// let timer = document.querySelector('#timer')
// let auto = document.querySelector('#auto')
// let stopAuto = document.querySelector('#stopAuto')
// let tr = document.querySelector('#tr')
// let ty = document.querySelector('#ty')
// let tg = document.querySelector('#tg')

// let intervalId = null

// function setLight(r, y, g){
// 	red.style.backgroundColor = r ? 'red' : '#591713'
// 	yellow.style.backgroundColor = y ? 'yellow' : '#706012'
// 	green.style.backgroundColor = g ? 'lime' : '#023d02'
// }

// const phases = [
// 	{ input: tr, show: () => setLight(true, false, false) },
// 	{ input: ty, show: () => setLight(false, true, false) },
// 	{ input: tg, show: () => setLight(false, false, true) }
// ]

// function stopTimer(){
// 	clearInterval(intervalId)
// 	intervalId = null
// }

// auto.addEventListener('click', function(){
// 	stopTimer()
// 	let i = 0
// 	let left = 0

// 	function startPhase(){
// 		left = Math.max(1, Number(phases[i].input.value) || 1)
// 		phases[i].show()
// 		timer.textContent = left
// 	}

// 	startPhase()
// 	intervalId = setInterval(function(){
// 		left--
// 		if(left <= 0){
// 			i = (i + 1) % phases.length
// 			startPhase()
// 		}else{
// 			timer.textContent = left
// 		}
// 	}, 1000)
// })

// stopAuto.addEventListener('click', function(){
// 	stopTimer()
// 	timer.textContent = 0
// })

// // қўлда босилганда авто ўчади
// btnr.addEventListener('click', stopTimer)
// btny.addEventListener('click', stopTimer)
// btng.addEventListener('click', stopTimer)























// let box = document.querySelector("#box")
// let btny = document.querySelector("#btny")
// let btnq = document.querySelector("#btnq")
// let btns = document.querySelector("#btns")


// btny.addEventListener("click", function(){
// 	box.style.backgroundColor = "Green"
// 	box.style.borderRadius = "40px"
// 	box.style.textAlign = "Center"
// 	box.textContent = "Yashil boldi"
// });

// btnq.addEventListener("click", function(){
// 	box.style.backgroundColor = "Red"
// 	box.style.borderRadius = "40px"
// 	box.style.textAlign = "Center"
// 	box.textContent = "Qizil boldi"
// });

// btns.addEventListener("click", function(){
// 	box.style.backgroundColor = "Yellow"
// 	box.style.borderRadius = "40px"
// 	box.style.textAlign = "Center"
// 	box.textContent = "Sarik boldi"
// });

























// alert('Salom saytga hush kelibsiz!')
// prompt('yoshing qanchada? ')

// confirm('Вы точно хотите купить?')


// let son1 = prompt('birinchi sonni yoz')		
// let son2 = prompt('ikkinchi sonni yoz')

// document.getElementById("text").textContent = son1*son2;

// a = prompt("a nimaga teng?")
// b = prompt("b nimaga teng?")
// console.log(a*a)
// console.log(b*b) 

// son = prompt('son yoz')
// if(son % 2 == 0){
// 	console.log('juft')
// }else{
// 	console.log('toq')
// }

// sonlar = [12,7]
// a = prompt('a = ')
// b = prompt('b = ')
// c = prompt('c = ')
// sonlar[2] = a
// sonlar[3] = b
// sonlar[4] = c
// console.log()

// a = 5
// b = 9
// if(a < b){
// 	a = b
// }else{
// 	b = a
// }
// console.log("a =", a)
// console.log("b =", b)



// los = ['jamshid','ahror','sherzod']

// for(i=0; i<3; i=i+1){
// 	console.log(los[i])
// }

// sonlar = [12,4,56,7,15,19]

// for(i=0; i<6; i=i+1){
// 	if (sonlar[i] > 10){
// 		console.log(sonlar[i])
// 	}
// }
// let A = Number(prompt("Введите A:"));
// let B = Number(prompt("Введите B:"));

// let N = 0;

// for (let i = B - 1; i > A; i--) {
//     console.log(i);
//     N++;
// }

// console.log("Количество чисел N =", N);

// let price = Number(prompt("Введите цену 1 кг конфет:"));

// for (let i = 1; i <= 10; i++) {
//     console.log(i + " кг = " + (price * i));
// }


// tovar = ['iphone','redmi','samsung','lg']
// sena = [1800, 800, 1200, 950]

// for(i=0; i<tovar.lenght; i++){
// 	console.log(tovar[i], sena[i], "$ ekan")
// }

// sena = [32,34,35,12,16,78,90]
// sum = 0
// for(i=0; i<sena.length; i=i+1){
// 	sum = sum + sena[i]
// }
// console.log(sum)

// a = 32
// b = 45
// c = a
// a = b
// b = c

// i = 1
// while(i<5){
// 	console.log('Salom')
// 	i=i+1
// }
// function salom_ber() {
// 	alert('Assalomu aleykum')
// }

























