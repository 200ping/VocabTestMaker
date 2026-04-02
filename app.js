document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const csvUpload = document.getElementById('csv-upload');
    const presetSelect = document.getElementById('preset-select');
    const customUploadWrapper = document.getElementById('custom-upload-wrapper');
    const fileNameDisplay = document.getElementById('file-name');
    const dataStatus = document.getElementById('data-status');
    const rangeStart = document.getElementById('range-start');
    const rangeEnd = document.getElementById('range-end');
    const questionCount = document.getElementById('question-count');
    const generateBtn = document.getElementById('generate-btn');
    const printBtn = document.getElementById('print-btn');
    const testTbody = document.getElementById('test-tbody');
    const viewBtns = document.querySelectorAll('.view-btn');
    const printArea = document.getElementById('print-area');

    const modeEnJp = document.getElementById('mode-en-jp');
    const modeJpEn = document.getElementById('mode-jp-en');
    const colQuestionTitle = document.getElementById('col-question-title');
    const testSubtitle = document.getElementById('test-subtitle');

    // State
    let vocabData = []; // [{no: 1, en: "word", jp: "単語"}, ...]
    let generatedTest = [];
    let currentFileName = '';

    // Reset Display Data
    function resetData() {
        vocabData = [];
        dataStatus.textContent = 'データがありません';
        dataStatus.style.color = 'var(--text-muted)';
        generateBtn.disabled = true;
    }

    // Unified Parsing Logic
    function processBufferConfig(buffer, fileName) {
        // UTF-8でデコード
        const decoderUtf8 = new TextDecoder('utf-8');
        let text = decoderUtf8.decode(buffer);
        
        // 文字化けが起きた場合 (Replacement Characterが含まれるかチェック)
        if (text.includes('\uFFFD')) {
            const decoderSjis = new TextDecoder('shift-jis');
            text = decoderSjis.decode(buffer);
        }
        
        parseCSV(text);
        fileNameDisplay.textContent = fileName;
    }

    // Preset Selection Logic (Fetch from GitHub/Server)
    presetSelect.addEventListener('change', async (e) => {
        const val = e.target.value;
        if (!val) {
            customUploadWrapper.style.display = 'none';
            fileNameDisplay.textContent = 'ファイル未選択';
            resetData();
            return;
        }

        if (val === 'custom') {
            customUploadWrapper.style.display = 'flex';
            if (csvUpload.files[0]) {
                const file = csvUpload.files[0];
                currentFileName = file.name.replace(/\.[^/.]+$/, "");
                handleFileBuffer(file);
            } else {
                fileNameDisplay.textContent = 'ファイル未選択';
                resetData();
            }
        } else {
            customUploadWrapper.style.display = 'none';
            fileNameDisplay.textContent = `${val} を読み込み中...`;
            currentFileName = val.replace(/\.[^/.]+$/, "");
            
            try {
                // Fetch preset from server
                const response = await fetch(val);
                if (!response.ok) throw new Error('ネットワークエラー');
                const arrayBuffer = await response.arrayBuffer();
                processBufferConfig(arrayBuffer, val);
            } catch (err) {
                console.error(err);
                fileNameDisplay.textContent = 'ローカルではエラーになる可能性があります。(サーバー上で動かしてください)';
                resetData();
            }
        }
    });

    // Custom File Logic
    function handleFileBuffer(file) {
        const reader = new FileReader();
        reader.onload = (event) => {
             processBufferConfig(event.target.result, file.name);
        }
        reader.readAsArrayBuffer(file);
    }

    // File Upload & parsing
    csvUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        currentFileName = file.name.replace(/\.[^/.]+$/, "");
        handleFileBuffer(file);
    });

    function parseCSV(text) {
        const lines = text.split(/\r\n|\n/).filter(line => line.trim() !== '');
        vocabData = [];

        // Parse lines. Assume format: "1,condition,状態"
        lines.forEach((line) => {
            const parts = line.split(',');
            if (parts.length >= 3) {
                // Determine if first row is header by checking if the first column is a number
                const no = parseInt(parts[0].trim());
                if (!isNaN(no)) {
                    vocabData.push({
                        no: no,
                        en: parts[1].trim(),
                        jp: parts[2].trim()
                    });
                }
            }
        });

        if (vocabData.length > 0) {
            // Sort by number
            vocabData.sort((a, b) => a.no - b.no);

            // Update UI Defaults
            const minNo = vocabData[0].no;
            const maxNo = vocabData[vocabData.length - 1].no;
            rangeStart.value = minNo;
            rangeEnd.value = maxNo;
            dataStatus.textContent = `読込成功: ${vocabData.length}件 (No.${minNo} ~ ${maxNo})`;
            dataStatus.style.color = '#10b981'; // green
            generateBtn.disabled = false;
        } else {
            dataStatus.textContent = `データの読み込みに失敗しました。フォーマットを確認してください。`;
            dataStatus.style.color = '#ef4444'; // red
            generateBtn.disabled = true;
        }
    }

    // Generate Test
    generateBtn.addEventListener('click', () => {
        const start = parseInt(rangeStart.value);
        const end = parseInt(rangeEnd.value);
        const count = parseInt(questionCount.value);
        const isEnJp = modeEnJp.checked;

        // Validation
        if (start > end) {
            alert('開始番号は終了番号より小さくしてください。');
            return;
        }

        // Filter target range
        const targetWords = vocabData.filter(word => word.no >= start && word.no <= end);

        if (targetWords.length === 0) {
            alert('指定された範囲の単語データがありません。');
            return;
        }
        if (targetWords.length < count) {
            alert(`指定範囲内に単語が${targetWords.length}件しかありません。出題数を調整してください。`);
            return;
        }

        // Shuffle & Sample
        const shuffled = [...targetWords].sort(() => 0.5 - Math.random());
        generatedTest = shuffled.slice(0, count);

        // テスト情報の表示（例： basic_vocab 15番〜50番）
        testSubtitle.textContent = `(${currentFileName} 　  ${start}〜${end})`;

        renderTest(isEnJp);
        printBtn.disabled = false;
    });

    // Render logic
    function renderTest(isEnJp) {
        testTbody.innerHTML = '';

        colQuestionTitle.textContent = isEnJp ? '単語' : '意味（日本語）';

        generatedTest.forEach((word, index) => {
            const tr = document.createElement('tr');

            const tdNo = document.createElement('td');
            tdNo.className = 'td-no';
            tdNo.textContent = `(${index + 1})`; // Reference image uses (1) format

            const tdQuestion = document.createElement('td');
            tdQuestion.textContent = isEnJp ? word.en : word.jp;

            const tdAnswer = document.createElement('td');
            tdAnswer.className = 'td-answer';
            tdAnswer.textContent = isEnJp ? word.jp : word.en;

            tr.appendChild(tdNo);
            tr.appendChild(tdQuestion);
            tr.appendChild(tdAnswer);

            testTbody.appendChild(tr);
        });

        // Ensure we reset to answer hidden view when newly generated
        setPaperView('test');
    }

    // View Switching
    viewBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            if (generatedTest.length === 0) return;

            const view = e.target.dataset.view;
            setPaperView(view);
        });
    });

    function setPaperView(view) {
        // Update Buttons
        viewBtns.forEach(btn => {
            if (btn.dataset.view === view) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        // Update Paper Class
        if (view === 'answer') {
            printArea.classList.add('view-answer');
        } else {
            printArea.classList.remove('view-answer');
        }
    }

    // Print functionality
    printBtn.addEventListener('click', () => {
        window.print();
    });
});
