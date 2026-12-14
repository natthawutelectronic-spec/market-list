function reply(ok, error, duplicate, sentAt) {
  return ContentService.createTextOutput(JSON.stringify({
    ok: ok, error: error || '', duplicate: !!duplicate, sentAt: sentAt || ''
  })).setMimeType(ContentService.MimeType.JSON)
}

// Accept the raster A4 document produced by pdf.mjs.
function validDocument(bytes) {
  if (bytes.length > 8388608 || bytes.length < 100) return false
  var doc = Utilities.newBlob(bytes).getDataAsString('ISO-8859-1')
  var end = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(doc)
  return /^%PDF-1\.4\s/.test(doc) && !!end &&
    doc.slice(Number(end[1]), Number(end[1])+4) === 'xref' &&
    doc.includes('/Type /Catalog /Pages 2 0 R') &&
    doc.includes('/Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89]') &&
    doc.includes('/Filter /DCTDecode') && doc.includes('stream\n\xff\xd8') &&
    doc.includes('trailer\n<< /Size ') && !/\/(JavaScript|OpenAction|Launch|EmbeddedFile)\b/.test(doc)
}

function doPost(e) {
  var lock
  try {
    var raw = e.postData.contents
    if (raw.length > 11200000) return reply(false, 'ไฟล์ใหญ่เกินกำหนด')
    var data = JSON.parse(raw)
    var props = PropertiesService.getScriptProperties()
    var secret = props.getProperty('SECRET')
    var email = props.getProperty('PRINTER_EMAIL')
    if (!secret || secret !== data.key) return reply(false, 'รหัสลับไม่ถูกต้อง')
    if (!email) return reply(false, 'ยังไม่ได้ตั้งค่าเครื่องพิมพ์')
    if (data.test === true) return reply(true)
    if (typeof data.contentHash !== 'string' || !/^[a-f0-9]{64}$/.test(data.contentHash) ||
        typeof data.pdfBase64 !== 'string' || !data.pdfBase64.startsWith('JVBERi0') ||
        data.pdfBase64.length > 11184812) return reply(false, 'ข้อมูลไม่ถูกต้อง')
    var bytes = Utilities.base64Decode(data.pdfBase64)
    if (!validDocument(bytes)) return reply(false, 'PDF ไม่ถูกต้อง')
    lock = LockService.getScriptLock()
    lock.waitLock(15000)
    var now = new Date()
    var today = Utilities.formatDate(now, 'Asia/Bangkok', 'yyyy-MM-dd')
    var log = JSON.parse(props.getProperty('PRINT_LOG') || '{}')
    if (log.date !== today) log = {date:today, count:0, hashes:{}}
    var previous = log.hashes[data.contentHash]
    if (previous && data.force !== true) return reply(true, '', true, previous)
    if (log.count >= 30) return reply(false, 'ครบโควต้า 30 ครั้งของวันนี้แล้ว')
    MailApp.sendEmail({
      to:email, subject:'Market list', body:'Market list',
      attachments:[Utilities.newBlob(bytes, 'application/pdf', 'market-list.pdf')]
    })
    var time = new Date().toISOString()
    log.hashes[data.contentHash] = time
    log.count++
    props.setProperty('PRINT_LOG', JSON.stringify(log))
    return reply(true, '', false, time)
  } catch (err) {
    return reply(false, 'ไม่แน่ใจว่าส่งสำเร็จ กรุณาดูเครื่องพิมพ์ก่อนส่งใหม่')
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock()
  }
}
