/**
 * VICO KAIZEN — Đồng bộ 2 chiều Google Sheet <-> Hệ thống Web
 * File riêng: VicoWebSync.gs (KHÔNG ghi đè code cũ trong Apps Script)
 *
 * Cách cài đặt an toàn khi Sheet đã có code cũ:
 * 1. Trong Apps Script bấm dấu "+" cạnh Files > Script, đặt tên "VicoWebSync", dán toàn bộ mã này vào.
 * 2. Để giữ nguyên menu cũ ('🛠️ QUẢN LÝ KAIZEN TỔNG') và có thêm menu đồng bộ:
 *    Thêm dòng  addVicoWebSyncMenu_();  vào cuối hàm onOpen() hiện có của bạn.
 * 3. Vào Project Settings (biểu tượng bánh răng) > Script Properties, thêm 2 biến:
 *    - SYNC_ENDPOINT = https://idea.ducthangloi.com/api/sync/sheet-to-web
 *    - SYNC_SECRET   = <giá trị GSHEET_SYNC_SECRET trong file backend/.env>
 * 4. Vào Triggers (biểu tượng đồng hồ) > Add Trigger:
 *    - Function: onEditSync | Event source: From spreadsheet | Event type: On edit
 * 5. Tab QĐ-CT: script tìm cột theo TÊN tiêu đề ở dòng 1 (không theo vị trí), nên cần đủ các cột:
 *    "Mã ý tưởng", "Tình trạng", "Tình trạng đăng bài", "Ngày Ký thưởng", "Ngày Đăng bài".
 *    Thiếu cột hoặc 2 cột trùng tên thì script dừng và báo lỗi (xem ở Executions).
 *    Muốn xem kết quả đồng bộ của QĐ-CT, thêm một cột tiêu đề "Trạng thái đồng bộ"; nếu không có
 *    cột này, lỗi được ghi thành ghi chú (note) ở ô Mã ý tưởng.
 */

var SYNC_SHEET_NAME = "Data";
var QDCT_SHEET_NAME = 'QĐ-CT';
var SYNC_STATUS_HEADER = 'Trạng thái đồng bộ';
var IGNORED_HEADERS = { 'Mã ý tưởng': true, 'Ngày gửi': true, 'Trạng thái đồng bộ': true };
// Tab QĐ-CT: các cột được tìm theo tên tiêu đề ở dòng 1, không theo vị trí
var QDCT_COLUMNS = {
  code: 'Mã ý tưởng',
  signStatus: 'Tình trạng',
  postStatus: 'Tình trạng đăng bài',
  signDate: 'Ngày Ký thưởng',
  postDate: 'Ngày Đăng bài'
};
var SYNC_NOTE_PREFIX = '[Đồng bộ Web] ';
var SEND_CHUNK_ROWS = 50;

function addVicoWebSyncMenu_() {
  SpreadsheetApp.getUi()
    .createMenu('🔄 Đồng bộ Web Kaizen')
    .addItem('Đồng bộ dòng đang chọn về Web', 'syncSelectedRows')
    .addItem('Đồng bộ toàn bộ bảng về Web', 'syncAllRows')
    .addToUi();
}

function getSyncConfig_() {
  var props = PropertiesService.getScriptProperties();
  var endpoint = props.getProperty('SYNC_ENDPOINT');
  var secret = props.getProperty('SYNC_SECRET');
  if (!endpoint || !secret) {
    throw new Error('Chưa khai báo SYNC_ENDPOINT hoặc SYNC_SECRET trong Script Properties');
  }
  return { endpoint: endpoint, secret: secret };
}

function onEditSync(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  var sheetName = sheet.getName();

  if (sheetName === QDCT_SHEET_NAME) {
    handleQdctEdit_(sheet, e);
    return;
  }
  if (sheetName !== SYNC_SHEET_NAME) return;

  var startRow = Math.max(2, e.range.getRow());
  var endRow = e.range.getRow() + e.range.getNumRows() - 1;
  if (endRow < startRow) return;

  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idCol = headers.indexOf('Mã ý tưởng') + 1;
  if (idCol <= 0) return;
  var statusCol = headers.indexOf(SYNC_STATUS_HEADER) + 1;

  var startCol = e.range.getColumn();
  var endCol = Math.min(lastCol, startCol + e.range.getNumColumns() - 1);
  var editor = (e.user && e.user.getEmail()) ? e.user.getEmail() : 'Google Sheet User';

  // Đọc gộp cả khối dòng được sửa trong một lần (đọc từng ô rất chậm khi dán nhiều dòng)
  var block = sheet.getRange(startRow, 1, endRow - startRow + 1, lastCol).getDisplayValues();
  var payloadRows = [];
  for (var i = 0; i < block.length; i++) {
    var ideaCode = String(block[i][idCol - 1] || '').trim();
    if (!ideaCode) continue;
    var fields = {};
    var hasField = false;
    for (var c = startCol; c <= endCol; c++) {
      var colName = String(headers[c - 1] || '').trim();
      if (!colName || IGNORED_HEADERS[colName] || fields.hasOwnProperty(colName)) continue;
      fields[colName] = block[i][c - 1];
      hasField = true;
    }
    if (hasField) {
      payloadRows.push({ row: startRow + i, ideaCode: ideaCode, fields: fields });
    }
  }

  sendInChunks_(sheet, statusCol, 0, editor, payloadRows);
}

function handleQdctEdit_(sheet, e) {
  var startRow = Math.max(2, e.range.getRow());
  var endRow = e.range.getRow() + e.range.getNumRows() - 1;
  if (endRow < startRow) return;

  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var col = findQdctColumns_(headers);

  var startCol = e.range.getColumn();
  var endCol = startCol + e.range.getNumColumns() - 1;
  var touches = function (c) { return startCol <= c && c <= endCol; };
  if (!touches(col.signStatus) && !touches(col.signDate) && !touches(col.postStatus) && !touches(col.postDate)) return;

  var editor = (e.user && e.user.getEmail()) ? e.user.getEmail() : 'Google Sheet (QĐ-CT)';
  var tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var range = sheet.getRange(startRow, 1, endRow - startRow + 1, lastCol);
  var values = range.getValues();
  var display = range.getDisplayValues();
  var payloadRows = [];

  for (var i = 0; i < values.length; i++) {
    var ideaCode = String(display[i][col.code - 1] || '').trim();
    if (!ideaCode) continue;
    var fields = {};
    var fillIfEmpty = {};
    var signDate = toYmd_(values[i][col.signDate - 1], display[i][col.signDate - 1], tz);
    var postDate = toYmd_(values[i][col.postDate - 1], display[i][col.postDate - 1], tz);

    // Ngày ký: luôn lấy ngày thật ở cột "Ngày Ký thưởng". Chỉ khi cột đó trống mới đề
    // nghị ngày hôm nay, và Web chỉ dùng ngày đó nếu ý tưởng chưa có ngày ký.
    if (touches(col.signDate)) {
      fields['Ngày ký duyệt'] = signDate;
    } else if (touches(col.signStatus) && String(display[i][col.signStatus - 1] || '').trim() === 'Đã ký') {
      if (signDate) fields['Ngày ký duyệt'] = signDate;
      else fillIfEmpty['Ngày ký duyệt'] = today;
    }

    // Đăng FB: tương tự, với cột "Ngày Đăng bài"
    if (touches(col.postStatus)) {
      var postStatus = String(display[i][col.postStatus - 1] || '').trim();
      if (postStatus === 'Đã đăng') {
        fields['Đã đăng FB'] = 'Đã đăng';
        if (!touches(col.postDate)) {
          if (postDate) fields['Ngày đăng FB'] = postDate;
          else fillIfEmpty['Ngày đăng FB'] = today;
        }
      } else if (postStatus === '' || postStatus === 'Chưa đăng') {
        fields['Đã đăng FB'] = 'Chưa đăng';
      }
    }
    if (touches(col.postDate)) {
      fields['Ngày đăng FB'] = postDate;
      if (postDate) fields['Đã đăng FB'] = 'Đã đăng';
    }

    var item = { row: startRow + i, ideaCode: ideaCode, fields: fields };
    if (Object.keys(fillIfEmpty).length > 0) item.fillIfEmpty = fillIfEmpty;
    if (Object.keys(fields).length > 0 || item.fillIfEmpty) payloadRows.push(item);
  }

  var statusCol = indexOfHeader_(headers, SYNC_STATUS_HEADER) + 1;
  sendInChunks_(sheet, statusCol, col.code, editor, payloadRows);
}

function indexOfHeader_(headers, name) {
  var wanted = String(name).trim().toLowerCase();
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || '').trim().toLowerCase() === wanted) return i;
  }
  return -1;
}

// Thiếu cột hoặc có 2 cột trùng tên thì dừng hẳn, thay vì đoán và đọc nhầm cột
function findQdctColumns_(headers) {
  var col = {};
  var problems = [];
  for (var key in QDCT_COLUMNS) {
    var name = QDCT_COLUMNS[key];
    var matches = 0;
    for (var i = 0; i < headers.length; i++) {
      if (String(headers[i] || '').trim().toLowerCase() === name.toLowerCase()) {
        matches++;
        if (matches === 1) col[key] = i + 1;
      }
    }
    if (matches === 0) problems.push('thiếu cột "' + name + '"');
    if (matches > 1) problems.push('có ' + matches + ' cột cùng tên "' + name + '"');
  }
  if (problems.length > 0) {
    throw new Error('Tab ' + QDCT_SHEET_NAME + ': ' + problems.join(', ') + '. Không đồng bộ để tránh đọc nhầm cột.');
  }
  return col;
}

// Ô ngày được Sheets trả về dạng Date: chuẩn hoá về yyyy-MM-dd theo múi giờ của
// file, không phụ thuộc cách hiển thị (vd. "6-Jan-2026").
function toYmd_(value, display, tz) {
  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, tz, 'yyyy-MM-dd');
  }
  return String(display == null ? '' : display).trim();
}

function syncSelectedRows() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SYNC_SHEET_NAME);
  if (!sheet) return;
  var range = sheet.getActiveRange();
  if (!range) return;
  syncRowRange_(sheet, range.getRow(), range.getRow() + range.getNumRows() - 1);
}

function syncAllRows() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SYNC_SHEET_NAME);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  syncRowRange_(sheet, 2, lastRow);
}

function syncRowRange_(sheet, fromRow, toRow) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idCol = headers.indexOf('Mã ý tưởng') + 1;
  if (idCol <= 0) return;
  var statusCol = headers.indexOf(SYNC_STATUS_HEADER) + 1;
  var start = Math.max(2, fromRow);
  var count = toRow - start + 1;
  if (count <= 0) return;

  var displayValues = sheet.getRange(start, 1, count, lastCol).getDisplayValues();
  var payloadRows = [];
  for (var i = 0; i < displayValues.length; i++) {
    var rowVals = displayValues[i];
    var ideaCode = String(rowVals[idCol - 1] || '').trim();
    if (!ideaCode) continue;
    var fields = {};
    var seen = {};
    for (var c = 0; c < headers.length; c++) {
      var colName = String(headers[c] || '').trim();
      if (!colName || IGNORED_HEADERS[colName] || seen[colName]) continue;
      seen[colName] = true;
      // Đồng bộ hàng loạt: bỏ qua ô trống để không xoá dữ liệu trên Web.
      // Muốn xoá một giá trị, hãy xoá trực tiếp ô đó (trigger onEditSync sẽ gửi).
      if (String(rowVals[c] == null ? '' : rowVals[c]).trim() === '') continue;
      fields[colName] = rowVals[c];
    }
    payloadRows.push({ row: start + i, ideaCode: ideaCode, fields: fields });
  }

  sendInChunks_(sheet, statusCol, 0, 'Google Sheet Batch', payloadRows);
}

function sendInChunks_(sheet, statusCol, noteCol, editor, payloadRows) {
  for (var idx = 0; idx < payloadRows.length; idx += SEND_CHUNK_ROWS) {
    sendRowsToWeb_(sheet, statusCol, noteCol, editor, payloadRows.slice(idx, idx + SEND_CHUNK_ROWS));
  }
}

function sendRowsToWeb_(sheet, statusCol, noteCol, editor, payloadRows) {
  var cfg = getSyncConfig_();
  var res = UrlFetchApp.fetch(cfg.endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-SYNC-SECRET': cfg.secret },
    payload: JSON.stringify({
      editor: editor,
      rows: payloadRows.map(function (item) {
        return { ideaCode: item.ideaCode, fields: item.fields, fillIfEmpty: item.fillIfEmpty };
      }),
    }),
    muteHttpExceptions: true,
  });

  if (statusCol <= 0 && noteCol <= 0) return;
  var data = {};
  try { data = JSON.parse(res.getContentText() || '{}'); } catch (err) {}
  var results = data.results || [];
  for (var i = 0; i < payloadRows.length; i++) {
    var result = results[i];
    var msg = result ? result.message : ('HTTP ' + res.getResponseCode());
    if (statusCol > 0) {
      sheet.getRange(payloadRows[i].row, statusCol).setValue(msg);
    } else {
      showSyncNote_(sheet.getRange(payloadRows[i].row, noteCol), result, msg);
    }
  }
}

// Tab không có cột "Trạng thái đồng bộ": báo lỗi bằng ghi chú (note) ở ô Mã ý tưởng.
// Chỉ đụng tới ghi chú do script tạo (bắt đầu bằng SYNC_NOTE_PREFIX), không bao giờ
// ghi đè hay xoá ghi chú do người dùng tự viết.
function showSyncNote_(cell, result, msg) {
  var current = String(cell.getNote() || '');
  if (current !== '' && current.indexOf(SYNC_NOTE_PREFIX) !== 0) return;
  var ok = result && (result.status === 'updated' || result.status === 'unchanged') &&
    !(result.warnings && result.warnings.length);
  if (ok) {
    if (current !== '') cell.setNote('');
    return;
  }
  cell.setNote(SYNC_NOTE_PREFIX + msg);
}
