import test from "node:test";
import assert from "node:assert/strict";
import { AxiosError, AxiosHeaders } from "axios";
import { errorText, getErrorMessage, presetErrorText, refundText } from "../lib/error-messages";

function failure(status: number, data: unknown) {
  const config = { headers: new AxiosHeaders() };
  const response = { status, data, statusText: "", headers: {}, config };
  return new AxiosError("failed", undefined, config, undefined, response);
}

test("TST-COM-28: a code becomes its text, without the technical cause", () => {
  const { description } = getErrorMessage(
    "project-process",
    failure(503, { code: "SOURCE_UNAVAILABLE", message: "ENOENT /images/users/1" }),
  );
  assert.equal(description, "Não foi possível ler os ficheiros do projeto. Tenta novamente.");
});

test("TST-COM-07: the quota error shows both numbers", () => {
  const error = failure(403, { code: "QUOTA_EXCEEDED", details: { needed: 2, available: 1 } });
  assert.equal(
    getErrorMessage("project-process", error).description,
    "Esta execução precisa de 2 operações e tens 1 disponíveis hoje.",
  );
});

test("TST-COM-49: an unknown code still gives a text in Portuguese", () => {
  assert.equal(errorText("SOMETHING_NEW"), "Não foi possível processar o ficheiro.");
});

test("the errors of the sets of tools never show the English text of the server", () => {
  assert.equal(presetErrorText(failure(409, "A preset with that name already exists."), "x"), "Já tens um conjunto com esse nome.");
  assert.equal(presetErrorText(failure(404, "Preset not found."), "Erro ao eliminar o conjunto."), "Erro ao eliminar o conjunto.");
  assert.match(presetErrorText(failure(400, { code: "PRESET_TOO_SMALL" }), "x"), /pelo menos 2 ferramentas/);
});

test("the errors of the base keep their text", () => {
  const { description } = getErrorMessage("project-update", failure(404, "Project not found"));
  assert.equal(description, "Project not found");
});

test("TST-COM-39: the refund is only mentioned when there is one", () => {
  assert.equal(refundText(0), null);
  assert.equal(refundText(1), "Foi devolvida 1 operação.");
  assert.equal(refundText(3), "Foram devolvidas 3 operações.");
});

test("TST-COM-28: what the server says about itself is not shown in a project", () => {
  for (const status of [500, 501, 503]) {
    const { description } = getErrorMessage("project-process", failure(status, "Projects service unavailable"));
    assert.match(description, /^Ocorreu um erro ao processar o projeto/);
  }
});
