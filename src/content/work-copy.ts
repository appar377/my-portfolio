import { workCases as ownerWorkCases, type WorkCase } from "./work";
import { portfolioCopy, type ProjectCopy } from "./portfolio-copy";

const projectIds = new Map([
  ["business-web-mobile", "used_car"],
  ["workflow-automation", "web_automation"],
  ["investment-information", "investor_information"],
  ["recruitment-matching", "job_matching"],
  ["messaging-automation", "messaging_automation"],
  ["web-card-game", "web_card_game"],
]);

// Keep the source document on the server and pass only the public fields to the UI.
type DisplayWorkCase = Pick<WorkCase, "id" | "title" | "category" | "period" | "technologies"> &
  Pick<ProjectCopy, "sections">;

function studioVoice(sentence: string) {
  return sentence.replace(/^I /, "We ").replace(/^My /, "Our ");
}

export const displayWorkCases: DisplayWorkCase[] = ownerWorkCases.map(
  ({ id, category, period }) => {
    const copy = portfolioCopy.projects.find((project) => project.id === projectIds.get(id));
    if (!copy) throw new Error(`Approved portfolio copy is missing for route: ${id}`);

    return {
      id,
      category,
      period,
      title: copy.title,
      technologies: copy.stack,
      sections: copy.sections.map(({ title, body }) => ({
        title,
        body: { ja: body.ja, en: studioVoice(body.en) },
      })),
    };
  },
);

export function findDisplayWork(id: string) {
  return displayWorkCases.find((work) => work.id === id);
}

export function findNextWork(id: string) {
  const index = displayWorkCases.findIndex((work) => work.id === id);
  return displayWorkCases[(index + 1) % displayWorkCases.length];
}
