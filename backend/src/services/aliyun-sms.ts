import { createHmac, randomBytes } from 'crypto'

const ENDPOINT = 'https://dysmsapi.aliyuncs.com'

export function getAliyunSmsConfig() {
  const accessKeyId = String(
    process.env.ALIYUN_SMS_ACCESS_KEY_ID
    || process.env.ALIYUN_ACCESS_KEY_ID
    || '',
  ).trim()
  const accessKeySecret = String(
    process.env.ALIYUN_SMS_ACCESS_KEY_SECRET
    || process.env.ALIYUN_ACCESS_KEY_SECRET
    || '',
  ).trim()
  const signName = String(process.env.ALIYUN_SMS_SIGN_NAME || '郑州云网').trim()
  const templateCode = String(process.env.ALIYUN_SMS_TEMPLATE_CODE || 'SMS_512591238').trim()
  return { accessKeyId, accessKeySecret, signName, templateCode }
}

export function isAliyunSmsConfigured(): boolean {
  const { accessKeyId, accessKeySecret, signName, templateCode } = getAliyunSmsConfig()
  return !!(accessKeyId && accessKeySecret && signName && templateCode)
}

function percentEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/\+/g, '%20')
    .replace(/\*/g, '%2A')
    .replace(/%7E/g, '~')
}

async function callDysmsapi(action: string, params: Record<string, string>): Promise<Record<string, any>> {
  const { accessKeyId, accessKeySecret } = getAliyunSmsConfig()
  if (!accessKeyId || !accessKeySecret) {
    throw new Error('短信服务未配置：缺少 AccessKey')
  }

  const common: Record<string, string> = {
    Format: 'JSON',
    Version: '2017-05-25',
    AccessKeyId: accessKeyId,
    SignatureMethod: 'HMAC-SHA1',
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    SignatureVersion: '1.0',
    SignatureNonce: randomBytes(16).toString('hex'),
    Action: action,
    ...params,
  }

  const sortedKeys = Object.keys(common).sort()
  const canonicalized = sortedKeys
    .map((k) => `${percentEncode(k)}=${percentEncode(common[k])}`)
    .join('&')
  const stringToSign = `POST&${percentEncode('/')}&${percentEncode(canonicalized)}`
  const signature = createHmac('sha1', `${accessKeySecret}&`)
    .update(stringToSign)
    .digest('base64')

  const body = new URLSearchParams()
  for (const k of sortedKeys) body.set(k, common[k])
  body.set('Signature', signature)

  const resp = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  const text = await resp.text()
  let json: Record<string, any>
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`短信接口响应异常 (HTTP ${resp.status})`)
  }
  return json
}

export async function sendAliyunSmsCode(phone: string, code: string): Promise<{ requestId?: string }> {
  const { signName, templateCode } = getAliyunSmsConfig()
  if (!signName || !templateCode) {
    throw new Error('短信服务未配置：缺少签名或模板')
  }

  const result = await callDysmsapi('SendSms', {
    PhoneNumbers: phone,
    SignName: signName,
    TemplateCode: templateCode,
    TemplateParam: JSON.stringify({ code }),
  })

  if (String(result?.Code || '') !== 'OK') {
    const msg = String(result?.Message || '短信发送失败')
    throw new Error(msg)
  }
  return { requestId: result.RequestId }
}
