const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTmmN06MWU47i2UzJO0oC2qx5nsoIgVLM5RUXpgHeo5qo8I4vXmLO5DfkBvPht_5U97AhN_s83aRCZY/pub?output=csv";

let wordDatabase = {}; 
let port, writer;

let wordUsageHistory = JSON.parse(localStorage.getItem('spireTeakHistory')) || {};

async function loadSpeechDatabase() {
    try {
        const response = await fetch(SHEET_CSV_URL);
        const data = await response.text();
        parseCSV(data);
        console.log("คลังคำศัพท์อัปเดตจาก Google Sheets สำเร็จ!", wordDatabase);
    } catch (error) {
        console.error("โหลดข้อมูลจาก Sheets ไม่สำเร็จ:", error);
    }
}

function parseCSV(csvText) {
    const lines = csvText.split("\n");
    wordDatabase = {}; 
    
    for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        
        const columns = lines[i].split(",");
        const word = columns[0].trim();
        
        wordDatabase[word] = {
            pronounce: columns[1].trim(),
            audioTrack: columns[2].trim(),
            jawAngles: columns[3].trim().split(";").map(Number),   
            tongueAngles: columns[4].trim().split(";").map(Number) 
        };
    }
}

let currentWordData = null;
let currentWordName = "";

function searchWord() {
    const query = document.getElementById("searchInput").value.trim();
    const resultBox = document.getElementById("resultBox");
    const errorBox = document.getElementById("errorBox");
    const wordTitle = document.getElementById("wordTitle");
    const wordPronounce = document.getElementById("wordPronounce");

    if (wordDatabase[query]) {
        currentWordData = wordDatabase[query];
        currentWordName = query;

        wordTitle.innerText = `คำที่ค้นหา: ${query}`;
        wordPronounce.innerText = currentWordData.pronounce;
        wordPronounce.style.display = "inline-block"; 
        
        resultBox.style.display = "block";
        errorBox.style.display = "none";
    } else {
        resultBox.style.display = "none";
        errorBox.style.display = "block";
        currentWordData = null;
    }
}

async function sendToRobot() {
    if (!writer) {
        alert("กรุณาเชื่อมต่อหุ่นยนต์ก่อนส่งคำสั่งครับ!");
        return;
    }
    if (!currentWordData) return;

    // 1. ส่งรหัสแทร็กเสียงไปยัง Arduino (เช่น "TRACK_11")
    await writer.write(`TRACK_${currentWordData.audioTrack}\n`);
    await new Promise(r => setTimeout(r, 50)); 

    // 2. ส่งลูปขยับองศาทีละจังหวะสอดรับกับไฟล์เสียง (เช่น "MOVE:15,0")
    const totalStages = currentWordData.jawAngles.length;
    for (let i = 0; i < totalStages; i++) {
        const jaw = currentWordData.jawAngles[i];
        const tongue = currentWordData.tongueAngles[i];
        
        await writer.write(`MOVE:${jaw},${tongue}\n`);
        await new Promise(r => setTimeout(r, 250)); // ดีเลย์พยางค์ละ 250ms
    }

    await writer.write("HOME\n");
    recordWordUsage(currentWordName); 
}

window.addEventListener('DOMContentLoaded', loadSpeechDatabase);

function recordWordUsage(word) {
    if (!word) return;
    wordUsageHistory[word] = (wordUsageHistory[word] || 0) + 1;
    localStorage.setItem('spireTeakHistory', JSON.stringify(wordUsageHistory));
}
function switchTab(tabId, buttonElement) {
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    document.querySelectorAll('.floating-tab-menu .tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    buttonElement.classList.add('active');
    if (tabId === 'stats-page') renderStats();
}
function renderStats() {
    const listContainer = document.getElementById("mostUsedList");
    listContainer.innerHTML = "";
    const sortedWords = Object.entries(wordUsageHistory).sort((a, b) => b[1] - a[1]);
    if (sortedWords.length === 0) {
        listContainer.innerHTML = `<p style="color:#8fa89b; text-align:center; margin-top:20px;">ยังไม่มีประวัติการฝึกออกเสียงเลยคราบบบ 🎈</p>`;
        return;
    }
    sortedWords.forEach(([word, count]) => {
        const card = document.createElement("div"); card.className = "stat-card";
        card.innerHTML = `<span class="stat-word">${word}</span><span class="stat-badge">ใช้งาน ${count} ครั้ง</span>`;
        listContainer.appendChild(card);
    });
}
function clearHistory() {
    if(confirm("คุณต้องการล้างประวัติทั้งหมดใช่หรือไม่?")) { wordUsageHistory = {}; localStorage.removeItem('spireTeakHistory'); renderStats(); }
}
document.getElementById('connectBtn').addEventListener('click', async () => {
    try {
        port = await navigator.serial.requestPort();
        await port.open({ baudRate: 9600 });
        const textEncoder = new TextEncoderStream();
        textEncoder.readable.pipeTo(port.writable);
        writer = textEncoder.writable.getWriter();
        document.getElementById('connectBtn').innerText = "✅ เชื่อมต่อหุ่นยนต์แล้ว";
        document.getElementById('connectBtn').style.backgroundColor = "#cce3de";
    } catch (error) { alert("การเชื่อมต่อล้มเหลว"); }
});