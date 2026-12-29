/*
 * نافذة تفاصيل العملية (عرض فقط) - ملف مشترك بين الصفحات الخمسة.
 * أي تعديل في الحقول أو الشكل أو مدة الاستعلام يتم هنا فقط.
 */
(function () {
  'use strict';

  // ===== الإعدادات =====
  const CLIENT_MAX_DAYS = 25;     // تنبيه العميل لو الاستعلام أقدم من كده
  const GUARANTOR_MAX_DAYS = 50;  // تنبيه الضامن لو الاستعلام أقدم من كده
  const WARNING_TEXT = 'يجب الانتباه إلى تاريخ الاستعلام قبل الصرف';

  const MIN_SCORE = 650;          // تنبيه لو التقييم الرقمي أقل من كده
  const SCORE_TEXT = 'تقييم الاستعلام محتاج مراجعة';

  // ألوان حالات المراجعة: أول قاعدة تنطبق هي اللي بتتاخد، وأي حالة تانية = برتقالي (تحت الإجراء)
  const STATUS_COLORS = [
    ['dm-none', /لم تتم المراجعة/],
    ['dm-no', /مرفوض|الغاء|إلغاء|ملغي|أكبر من الحد/],
    ['dm-ok', /مقبول|تمت الموافقة/]
  ];

  // ===== الحقول: [العنوان، اسم العمود، النوع] =====
  const CLIENT = [
    ['الاسم', 'اسم_العميل|اسم_العميل_من_التقييم'],
    ['رقم البطاقة', 'رقم البطاقة العميل'],
    ['الاسم من I-Score', 'الاسم_من_الاي_سكور'],
    ['نتيجة التقييم', 'نتيجة_التقييم'],
    ['التقييم الرقمي', 'التقييم_الرقمى', 'score'],
    ['تاريخ الاستعلام', 'تاريخ_استعلام_العميل', 'inquiry:' + CLIENT_MAX_DAYS],
    ['تعليق الاستعلام', 'تعليق_استعلام_العميل', 'long'],
    ['رقم الحساب', 'رقم_الحساب_من_التقييم'],
    ['الإحداثيات', 'احداثيات الموقع', 'long']
  ];
  const GUARANTOR = [
    ['الاسم', 'اسم_الضامن'],
    ['رقم البطاقة', 'رقم بطاقة الضامن'],
    ['الاسم من I-Score', 'اسم_الضامن_من_الاي_سكور'],
    ['نتيجة التقييم', 'نتيجة_تقييم_الضامن'],
    ['التقييم الرقمي', 'تقييم_رقمى_الضامن', 'score'],
    ['تاريخ الاستعلام', 'تاريخ_استعلام_الضامن', 'inquiry:' + GUARANTOR_MAX_DAYS],
    ['تعليق الاستعلام', 'تعليق_استعلام_الضامن', 'long']
  ];
  const LOAN = [
    ['تاريخ القرض', 'تاريخ_القرض'],
    ['أخصائي القرض', 'اخصائى_القرض'],
    ['النشاط الثاني', 'النشاط_الثانى'],
    ['فرع العميل', 'فرع_العميل_من_القروض'],
    ['عدد أيام التأخير', 'عدد ايام التاخير'],
    ['عدد الأقساط', 'عدد الاقساط']
  ];
  const OPERATION = [
    ['المنطقة', 'المنطقه'],
    ['الفرع', 'الفرع'],
    ['القائم بالزيارة', 'القائم بالزياره'],
    ['القائم بالإدخال', 'اسم القائم بالادخال'],
    ['تاريخ الإدخال', 'created_at', 'date'],
    ['تم التحويل', 'تم التحويل', 'bool']
  ];
  // [الجهة، عمود القرار، عمود الملاحظات]
  const REVIEWS = [
    ['المراجعة الداخلية', 'المراجعة الداخلية', 'ملاحظات المراجعة الداخلية'],
    ['مسؤول المتابعة', 'مسؤول المتابعة', 'تعليق مسؤول المتابعة'],
    ['موافقة مسئول المشروع', 'موافقة مسئول المشروع', 'ملاحظات مسئول المشروع'],
    ['الإدارة', 'الادارة', 'ملاحظات الادارة']
  ];

  // ===== أدوات =====
  const esc = v => String(v).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function read(row, keys) {
    for (const k of keys.split('|')) {
      const v = row[k];
      if (v !== null && v !== undefined && v !== '') return v;
    }
    return null;
  }

  // عدد الأيام من تاريخ بصيغة YYYY-MM-DD حتى اليوم، أو null لو الصيغة غير مفهومة
  function daysSince(value) {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(value));
    if (!m) return null;
    const now = new Date();
    return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
                       Date.UTC(+m[1], m[2] - 1, +m[3])) / 86400000);
  }

  function field(row, [label, keys, type = '']) {
    let raw = read(row, keys);
    if (type.startsWith('inquiry:') && String(raw).startsWith('1900-01-01')) raw = null;
    let value = raw === null ? '—' : esc(raw);
    let cls = 'dm-field', extra = '';

    if (type === 'long') cls += ' dm-long';
    if (type === 'date' && raw !== null) value = esc(new Date(raw).toLocaleDateString('ar-EG'));
    if (type === 'bool') value = raw === true || raw === 'true' ? '✓ نعم' : '✗ لا';

    if (type === 'score' && raw !== null && Number(raw) > 0 && Number(raw) < MIN_SCORE) {
      cls += ' dm-long dm-old';
      extra = `<div class="dm-warn">⚠️ ${SCORE_TEXT} (أقل من ${MIN_SCORE})</div>`;
    }

    if (type.startsWith('inquiry:')) {
      cls += ' dm-long';
      const max = Number(type.split(':')[1]);
      const days = raw === null ? null : daysSince(raw);
      if (raw === null) {
        extra = '<div class="dm-note">لا يوجد تاريخ استعلام</div>';
      } else if (days === null) {
        extra = '<div class="dm-note">تعذر حساب عمر الاستعلام، راجع التاريخ يدويًا</div>';
      } else if (days > max) {
        cls += ' dm-old';
        extra = `<div class="dm-warn">⚠️ ${WARNING_TEXT} (منذ ${days} يوم)</div>`;
      }
    }
    return `<div class="${cls}"><dt>${label}</dt><dd>${value}</dd>${extra}</div>`;
  }

  const section = (title, fields, row, cls = '') =>
    `<section class="dm-box ${cls}"><h3>${title}</h3><dl>${fields.map(f => field(row, f)).join('')}</dl></section>`;

  function review(row, [title, decisionKey, notesKey]) {
    const d = read(row, decisionKey), n = read(row, notesKey);
    const color = d === null ? 'dm-none' : (STATUS_COLORS.find(([, re]) => re.test(d)) || ['dm-wait'])[0];
    return `<div class="dm-review ${color}"><h4>${title}</h4><strong>${d === null ? '—' : esc(d)}</strong>
      <p>${n === null ? 'لا توجد ملاحظات' : esc(n)}</p></div>`;
  }

  // ===== النافذة =====
  let rows = [], index = 0, overlay = null, lastFocus = null;

  const CSS = `
  #dmOverlay{position:fixed;inset:0;z-index:2000;background:rgba(10,25,45,.65);display:none;align-items:center;justify-content:center;padding:16px;direction:rtl;text-align:right}
  #dmOverlay.dm-open{display:flex}
  #dmOverlay *{box-sizing:border-box;margin:0;padding:0}
  #dmOverlay .dm-window{background:#f4f6f8;color:#1d2733;width:min(1100px,100%);max-height:94vh;display:flex;flex-direction:column;border-radius:10px;overflow:hidden}
  #dmOverlay header{background:#0f2846;color:#fff;padding:14px 20px;display:flex;gap:16px;align-items:center;justify-content:space-between}
  #dmOverlay header h2{font-size:20px;color:#fff;border:0}
  #dmOverlay header p{font-size:14px;display:flex;flex-wrap:wrap;gap:4px 20px;margin-top:4px}
  #dmOverlay button{font:inherit;font-size:14px;cursor:pointer;border:1px solid #c5ced8;background:#fff;color:#0f2846;border-radius:6px;padding:8px 18px;width:auto}
  #dmOverlay button:disabled{opacity:.4;cursor:default}
  #dmOverlay button:focus-visible{outline:3px solid #f0a500;outline-offset:2px}
  #dmOverlay .dm-body{overflow-y:auto;padding:16px;display:grid;grid-template-columns:1fr 1fr;gap:14px;align-content:start}
  #dmOverlay .dm-box{background:#fff;border:1px solid #dde3ea;border-radius:8px;padding:14px;min-width:0}
  #dmOverlay .dm-client{border-top:4px solid #1c6dd0}
  #dmOverlay .dm-guarantor{border-top:4px solid #16876c}
  #dmOverlay h3{font-size:16px;color:#0f2846;margin-bottom:10px;border:0}
  #dmOverlay dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}
  #dmOverlay .dm-long{grid-column:1/-1}
  #dmOverlay dt{font-size:12px;color:#657386}
  #dmOverlay dd{font-size:15px;font-weight:600;overflow-wrap:anywhere;white-space:pre-wrap}
  #dmOverlay .dm-old{background:#fdecec;border:2px solid #c62828;border-radius:6px;padding:8px}
  #dmOverlay .dm-old dt,#dmOverlay .dm-old dd,#dmOverlay .dm-warn{color:#b71c1c}
  #dmOverlay .dm-warn{font-size:14px;font-weight:700;margin-top:4px}
  #dmOverlay .dm-note{font-size:12px;color:#9a6700}
  #dmOverlay .dm-wide{grid-column:1/-1}
  #dmOverlay .dm-reviews{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
  #dmOverlay .dm-review{background:var(--bg);border:1px solid var(--line);border-top:5px solid var(--line);border-radius:6px;padding:10px;overflow-wrap:anywhere}
  #dmOverlay .dm-review strong{color:var(--ink)}
  #dmOverlay .dm-ok{--bg:#e6f5ea;--line:#2e7d32;--ink:#1b5e20}
  #dmOverlay .dm-no{--bg:#fdecec;--line:#c62828;--ink:#b71c1c}
  #dmOverlay .dm-wait{--bg:#fff4e0;--line:#e08600;--ink:#8a4b00}
  #dmOverlay .dm-none{--bg:#eef1f4;--line:#9aa5b1;--ink:#4a5563}
  #dmOverlay h4{font-size:13px;color:#657386;margin-bottom:4px}
  #dmOverlay .dm-review p{font-size:14px;margin-top:8px;padding:8px;background:#fff;border-right:3px solid var(--line);border-radius:4px;white-space:pre-wrap}
  #dmOverlay footer{display:flex;gap:12px;align-items:center;justify-content:center;padding:10px;border-top:1px solid #dde3ea;background:#fff;font-size:13px}
  @media (max-width:720px){#dmOverlay{padding:0}#dmOverlay .dm-window{max-height:100%;height:100%;border-radius:0}#dmOverlay .dm-body{grid-template-columns:1fr}}
  `;

  function build() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    overlay = document.createElement('div');
    overlay.id = 'dmOverlay';
    overlay.innerHTML = `
      <div class="dm-window" role="dialog" aria-modal="true" aria-labelledby="dmTitle">
        <header><div><h2 id="dmTitle"></h2><p id="dmSummary"></p></div>
          <button type="button" data-dm="close">إغلاق ✕</button></header>
        <div class="dm-body" id="dmBody"></div>
        <footer><button type="button" data-dm="prev">السابق</button><span id="dmCount"></span>
          <button type="button" data-dm="next">التالي</button></footer>
      </div>`;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', e => {
      const action = e.target === overlay ? 'close' : e.target.dataset.dm;
      if (action === 'close') close();
      if (action === 'prev') show(index - 1);
      if (action === 'next') show(index + 1);
    });
    document.addEventListener('keydown', e => {
      if (!overlay.classList.contains('dm-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') show(index - 1);
      if (e.key === 'ArrowLeft') show(index + 1);
    });
  }

  function show(i) {
    if (i < 0 || i >= rows.length) return;
    index = i;
    const row = rows[i];
    const $ = id => overlay.querySelector('#' + id);
    $('dmTitle').textContent = read(row, 'اسم_العميل|اسم_العميل_من_التقييم') || 'تفاصيل العملية';
    $('dmSummary').innerHTML = [['كود العميل', 'كود_العميل'], ['رقم البطاقة', 'رقم البطاقة العميل'], ['المبلغ المطلوب', 'المبلغ المطلوب']]
      .map(([l, k]) => `<span>${l}: <b>${esc(read(row, k) ?? '—')}</b></span>`).join('');
    $('dmBody').innerHTML =
      section('بيانات العميل', CLIENT, row, 'dm-client') +
      section('بيانات الضامن', GUARANTOR, row, 'dm-guarantor') +
      section('بيانات القرض', LOAN, row) +
      section('معلومات العملية', OPERATION, row) +
      `<section class="dm-box dm-wide"><h3>المراجعة والمتابعة</h3><div class="dm-reviews">${REVIEWS.map(r => review(row, r)).join('')}</div></section>`;
    $('dmBody').scrollTop = 0;
    $('dmCount').textContent = `${i + 1} من ${rows.length}`;
    overlay.querySelector('[data-dm="prev"]').disabled = i === 0;
    overlay.querySelector('[data-dm="next"]').disabled = i === rows.length - 1;
  }

  function close() {
    overlay.classList.remove('dm-open');
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }

  window.openDetails = function (list, i) {
    if (!overlay) build();
    rows = list;
    lastFocus = document.activeElement;
    overlay.classList.add('dm-open');
    document.body.style.overflow = 'hidden';
    show(i);
    overlay.querySelector('[data-dm="close"]').focus();
  };
})();
