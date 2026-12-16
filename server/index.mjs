import { createRoomServer } from './rooms.mjs'

const port = Number(process.env.PORT ?? 8787)
const { http } = createRoomServer()
http.on('error', (error) => {
  console.error('Room server error:', error.code)
  process.exitCode = 1
})
http.listen(port, '0.0.0.0', () => console.log('Room server listening on port', http.address().port))
