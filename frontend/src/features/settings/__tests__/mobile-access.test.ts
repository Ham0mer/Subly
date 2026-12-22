import { expect, test } from 'vitest'
import { mobileAddress } from '../MobileAccess'

test('分享前端地址时保留端口并排除 URL 凭据、查询参数和页面片段', () => {
  expect(mobileAddress(new URL('https://name@example.org:8443/?private=1#/settings'))).toBe(
    'https://example.org:8443/',
  )
})

test('局域网服务器可生成地址，本地回环地址不生成无效二维码', () => {
  expect(mobileAddress(new URL('http://192.168.1.10:4319/#/home'))).toBe('http://192.168.1.10:4319/')
  for (const host of ['127.0.0.1', '127.0.0.2', 'localhost', 'sub.localhost', '[::1]']) {
    expect(mobileAddress(new URL('http://' + host + ':5173/'))).toBeNull()
  }
})
