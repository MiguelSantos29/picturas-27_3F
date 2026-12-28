// Failures that go away on their own: MongoDB or RabbitMQ cannot be reached for a
// while. Repeating is right for these; repeating a bug or an invalid message is not.
const CONNECTION = ["ECONNREFUSED", "ECONNRESET", "ECONNABORTED", "ETIMEDOUT", "EPIPE", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH"];
// Answers of a MongoDB that is starting, stopping or out of time
const SERVER = [6, 7, 50, 89, 91, 189, 262, 9001, 10107, 11600, 11602, 13435, 13436];

function isPassing(error) {
  if (!error) return false;
  const { name = "", code, message = "" } = error;
  if (name === "MongoServerError") return SERVER.includes(code);
  return (
    /^Mongo(ose)?(Network|ServerSelection|NotConnected|ConnectionPool|PoolCleared|WaitQueue|TopologyClosed|Expired)/.test(name) ||
    CONNECTION.includes(code) ||
    /buffering timed out|RabbitMQ did not confirm|Channel closed|Connection closed|Channel ended/i.test(message) ||
    isPassing(error.cause)
  );
}

module.exports = { isPassing };
