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
 */

var SYNC_SHEET_NAME = 'Data';
var QDCT_SHEET_NAME = 'QĐ-CT';
var IGNORED_HEADERS = { 'Mã ý tưởng': true, 'Ngày gửi': true, 'Trạng thái đồng bộ': true };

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

  var startRow = e.range.getRow();
  var numRows = e.range.getNumRows();
  if (startRow + numRows - 1 < 2) return;

  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idCol = headers.indexOf('Mã ý tưởng') + 1;
  if (idCol <= 0) return;
  var statusCol = headers.indexOf('Trạng thái đồng bộ') + 1;

  var startCol = e.range.getColumn();
  var numCols = e.range.getNumColumns();
  var editor = (e.user && e.user.getEmail()) ? e.user.getEmail() : 'Google Sheet User';

  var payloadRows = [];
  for (var r = Math.max(2, startRow); r < startRow + numRows; r++) {
    var ideaCode = String(sheet.getRange(r, idCol).getValue() || '').trim();
    if (!ideaCode) continue;
    var fields = {};
    var hasField = false;
    for (var c = startCol; c < startCol + numCols; c++) {
      var colName = String(headers[c - 1] || '').trim();
      if (!colName || IGNORED_HEADERS[colName] || fields.hasOwnProperty(colName)) continue;
      fields[colName] = sheet.getRange(r, c).getDisplayValue();
      hasField = true;
    }
    if (hasField) {
      payloadRows.push({ row: r, ideaCode: ideaCode, fields: fields });
    }
  }

  if (payloadRows.length === 0) return;
  sendRowsToWeb_(sheet, statusCol, editor, payloadRows);
}

function handleQdctEdit_(sheet, e) {
  var startRow = e.range.getRow();
  var numRows = e.range.getNumRows();
  if (startRow + numRows - 1 < 2) return;

  var startCol = e.range.getColumn();
  var endCol = startCol + e.range.getNumColumns() - 1;
  var editor = (e.user && e.user.getEmail()) ? e.user.getEmail() : 'Google Sheet (QĐ-CT)';
  var todayYmd = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  var payloadRows = [];

  for (var r = Math.max(2, startRow); r < startRow + numRows; r++) {
    var ideaCode = String(sheet.getRange(r, 2).getValue() || '').trim(); // Cột B: Mã ý tưởng
    if (!ideaCode) continue;
    var fields = {};
    var hasField = false;

    // Cột L (12): Tình trạng -> "Đã ký" | Cột U (21): Ngày Ký thưởng
    if (startCol <= 12 && endCol >= 12) {
      if (String(sheet.getRange(r, 12).getDisplayValue() || '').trim() === 'Đã ký') {
        fields['Ngày ký duyệt'] = todayYmd;
        hasField = true;
      }
    }
    if (startCol <= 21 && endCol >= 21) {
      var signVal = String(sheet.getRange(r, 21).getDisplayValue() || '').trim();
      fields['Ngày ký duyệt'] = signVal;
      hasField = true;
    }

    // Cột Q (17): Tình trạng đăng bài -> "Đã đăng" | Cột V (22): Ngày Đăng bài
    if (startCol <= 17 && endCol >= 17) {
      var postStatus = String(sheet.getRange(r, 17).getDisplayValue() || '').trim();
      if (postStatus === 'Đã đăng') {
        fields['Đã đăng FB'] = 'Đã đăng';
        fields['Ngày đăng FB'] = todayYmd;
        hasField = true;
      } else if (postStatus === '' || postStatus === 'Chưa đăng') {
        fields['Đã đăng FB'] = 'Chưa đăng';
        hasField = true;
      }
    }
    if (startCol <= 22 && endCol >= 22) {
      var postVal = String(sheet.getRange(r, 22).getDisplayValue() || '').trim();
      fields['Ngày đăng FB'] = postVal;
      if (postVal) fields['Đã đăng FB'] = 'Đã đăng';
      hasField = true;
    }

    if (hasField) {
      payloadRows.push({ row: r, ideaCode: ideaCode, fields: fields });
    }
  }

  if (payloadRows.length === 0) return;
  sendRowsToWeb_(sheet, 0, editor, payloadRows);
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
  var statusCol = headers.indexOf('Trạng thái đồng bộ') + 1;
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

  for (var idx = 0; idx < payloadRows.length; idx += 50) {
    sendRowsToWeb_(sheet, statusCol, 'Google Sheet Batch', payloadRows.slice(idx, idx + 50));
  }
}

function sendRowsToWeb_(sheet, statusCol, editor, payloadRows) {
  var cfg = getSyncConfig_();
  var res = UrlFetchApp.fetch(cfg.endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-SYNC-SECRET': cfg.secret },
    payload: JSON.stringify({
      editor: editor,
      rows: payloadRows.map(function (item) {
        return { ideaCode: item.ideaCode, fields: item.fields };
      }),
    }),
    muteHttpExceptions: true,
  });

  if (statusCol <= 0) return;
  var data = {};
  try { data = JSON.parse(res.getContentText() || '{}'); } catch (err) {}
  var results = data.results || [];
  for (var i = 0; i < payloadRows.length; i++) {
    var msg = results[i] ? results[i].message : ('HTTP ' + res.getResponseCode());
    sheet.getRange(payloadRows[i].row, statusCol).setValue(msg);
  }
}
