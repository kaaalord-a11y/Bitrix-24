// Smoke тест API Bitrix-24
// Запуск node qa/smoke.mjs
// Другой адрес BASE_URL=http://localhost:3000/api node qa/smoke.mjs

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000/api').replace(/\/+$/, '')
const results = []
let token = ''
let boardId = ''
const stamp = Date.now()
const user = {
  email: `qa.smoke.${stamp}@example.com`,
  password: 'Passw0rd123',
  name: 'QA Smoke'
}

function pickToken(body) {
  return body?.token ?? body?.accessToken ?? body?.data?.token
}

function pickId(body) {
  return body?.board?.id ?? body?.id ?? body?._id ?? body?.data?.id
}

function listBoards(body) {
  if (Array.isArray(body)) return body
  return body?.boards ?? body?.items ?? body?.data ?? []
}

async function call(method, path, options = {}) {
  const headers = { Accept: 'application/json', ...(options.headers ?? {}) }
  let body
  if (options.raw !== undefined) {
    body = options.raw
    headers['Content-Type'] ??= 'application/json'
  } else if (options.body !== undefined) {
    body = JSON.stringify(options.body)
    headers['Content-Type'] ??= 'application/json'
  }
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const res = await fetch(BASE + path, { method, headers, body })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  return { status: res.status, json, text }
}

function expectStatus(res, allowed, label) {
  const list = Array.isArray(allowed) ? allowed : [allowed]
  if (!list.includes(res.status)) {
    throw new Error(`${label} ожидали ${list.join(' или ')} получили ${res.status} ${res.text.slice(0, 200)}`)
  }
}

async function check(name, fn) {
  try {
    await fn()
    results.push({ name, ok: true })
    console.log(`PASS ${name}`)
  } catch (error) {
    results.push({ name, ok: false, error: error.message })
    console.log(`FAIL ${name} ${error.message}`)
  }
}

function decodeJwt(jwt) {
  const parts = jwt.split('.')
  const decode = (part) =>
    JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
  return { header: decode(parts[0]), payload: decode(parts[1]), parts }
}

async function main() {
  console.log(`Smoke ${BASE}`)

  await check('ENV health 200', async () => {
    const res = await call('GET', '/health')
    expectStatus(res, 200, 'health')
  })

  let register
  await check('REG успех 201', async () => {
    register = await call('POST', '/auth/register', { body: user })
    expectStatus(register, 201, 'register')
  })

  await check('REG нет пароля в ответе', async () => {
    if (!register) throw new Error('регистрации нет')
    if (/passwordHash|"password"/i.test(register.text)) throw new Error('пароль в ответе')
  })

  await check('REG дубликат 409', async () => {
    const res = await call('POST', '/auth/register', { body: user })
    expectStatus(res, [400, 409], 'duplicate')
  })

  await check('REG неверный email 400', async () => {
    const res = await call('POST', '/auth/register', {
      body: { email: 'bad', password: user.password, name: 'QA' }
    })
    expectStatus(res, 400, 'bad email')
  })

  await check('REG короткий пароль 400', async () => {
    const res = await call('POST', '/auth/register', {
      body: { email: `qa.short.${stamp}@example.com`, password: '123', name: 'QA' }
    })
    expectStatus(res, 400, 'short password')
  })

  await check('AUTH неверный пароль 401', async () => {
    const res = await call('POST', '/auth/login', {
      body: { email: user.email, password: 'wrong-password' }
    })
    expectStatus(res, 401, 'wrong password')
  })

  await check('AUTH вход и токен', async () => {
    const res = await call('POST', '/auth/login', {
      body: { email: user.email, password: user.password }
    })
    expectStatus(res, 200, 'login')
    token = pickToken(res.json)
    if (!token) throw new Error('токена нет')
  })

  await check('JWT три части и exp', async () => {
    if (!token) throw new Error('токена нет')
    const { parts, payload } = decodeJwt(token)
    if (parts.length !== 3) throw new Error(`частей ${parts.length}`)
    if (payload.exp && payload.exp * 1000 < Date.now()) throw new Error('токен истек')
  })

  await check('AUTH me 200', async () => {
    const res = await call('GET', '/auth/me', { token })
    expectStatus(res, 200, 'me')
  })

  await check('AUTH me без токена 401', async () => {
    const res = await call('GET', '/auth/me')
    expectStatus(res, 401, 'me without token')
  })

  await check('BOARD создание 201', async () => {
    const res = await call('POST', '/boards', {
      token,
      body: { title: `QA доска ${stamp}` }
    })
    expectStatus(res, 201, 'create board')
    boardId = pickId(res.json)
    if (!boardId) throw new Error('id доски нет')
  })

  await check('BOARD список 200', async () => {
    const res = await call('GET', '/boards', { token })
    expectStatus(res, 200, 'list boards')
    const boards = listBoards(res.json)
    if (!boards.some((item) => (item.id ?? item._id) === boardId)) {
      throw new Error('доски нет в списке')
    }
  })

  await check('BOARD по id 200', async () => {
    const res = await call('GET', `/boards/${boardId}`, { token })
    expectStatus(res, 200, 'get board')
  })

  await check('BOARD несуществующий 404', async () => {
    const res = await call('GET', '/boards/00000000-0000-4000-8000-000000000000', { token })
    expectStatus(res, 404, 'board 404')
  })

  await check('BOARD невалидный id 400', async () => {
    const res = await call('GET', '/boards/not-a-uuid', { token })
    expectStatus(res, 400, 'board bad id')
  })

  await check('BOARD без токена 401', async () => {
    const res = await call('GET', '/boards')
    expectStatus(res, 401, 'boards without token')
  })

  const failed = results.filter((item) => !item.ok)
  console.log(`Итог ${results.length - failed.length} из ${results.length}`)

  if (failed.length) {
    console.log('Провалы')
    for (const item of failed) console.log(`- ${item.name} ${item.error}`)
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error('Smoke не выполнился', error.message)
  process.exitCode = 1
})
