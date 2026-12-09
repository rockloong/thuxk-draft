import { sectionLabel, type Conflict, type PreparedSection } from './model';
import { overlap, parseTime } from './time';

export const POLICY_SOURCES = {
  enrollment: 'https://www.zlc.tsinghua.edu.cn/__local/B/AA/5F/7B0DFEBD614E6CF50716EF549D8_642315DF_1D6357.pdf#page=36',
  selfStudy: 'https://www.tsinghua.edu.cn/info/1142/1108.htm',
  guide: 'https://www.zlc.tsinghua.edu.cn/__local/A/73/B3/F9B581686E8C25718ACBB5E35FC_B356B109_2E450E.pdf#page=30',
  spring2027: 'https://info.tsinghua.edu.cn/f/info/xxfb_fg/xnzx/template/detail?xxid=520a6678f4f4497db33a5c3f6ac0da9e',
};

export interface RuleNotice { text: string; source: string }
export interface ConflictReview { conflicts: Conflict[]; notices: RuleNotice[] }

// Course titles provide prompts to check the category. They do not certify the category.
export function restrictionHint(section: PreparedSection): string {
  const title = section.name.replace(/\s/g, '');
  if (/^(?:体育|大学体育|重修体育|重补修体育)(?:$|[（(一二三四五六七八ⅠⅡⅢⅣⅤⅥ1-8])/.test(title)) return '体育课';
  if (/^(?:思想道德与法治|思想道德修养与法律基础|中国近现代史纲要|马克思主义基本原理(?:概论)?|毛泽东思想和中国特色社会主义理论体系概论|习近平新时代中国特色社会主义思想概论|形势与政策)(?:$|[（(])/.test(title)) return '思想政治理论课';
  if (/军事理论|军事技能|军事训练/.test(title)) return '军事理论与技能训练';
  if (/课程设计|综合论文训练/.test(title)) return '课程设计或综合论文训练';
  if (/实验(?:[（(][^）)]*[）)])?$/.test(title)) return '实验课';
  if (/实践|实习/.test(title)) return '实践类课程';
  return '';
}

export function reviewConflicts(sections: PreparedSection[], termWeeks: number): ConflictReview {
  const conflicts: Conflict[] = [];
  const notices: RuleNotice[] = [];
  const involved = new Set<PreparedSection>();
  for (let i = 0; i < sections.length; i++) for (let j = i + 1; j < sections.length; j++) {
    const left = sections[i], right = sections[j];
    const collisions = overlap(left, right);
    if (!collisions.length) continue;
    conflicts.push(...collisions.map(c => ({ left, right, ...c })));
    involved.add(left); involved.add(right);
    const complete = [left, right].every(s => !s.secondary && !s.labUrl && !parseTime(s.rawTime, termWeeks).warnings.length);
    const sameTime = left.occupancy.every((mask, slot) => mask === right.occupancy[slot]);
    if (sameTime) notices.push({
      text: `《${left.name}》与《${right.name}》的${complete ? '全部上课时段' : '全部已知时段'}重叠。请确认整门课程自修条件；不能仅依据“局部冲突”条款判断。`,
      source: POLICY_SOURCES.selfStudy,
    });
    if (restrictionHint(left) && restrictionHint(right)) notices.push({
      text: `这两门课的名称均涉及自修限制：${sectionLabel(left)}、${sectionLabel(right)}。若课程类型确认属于限制范围，则不能通过自修其中一门解决冲突。`,
      source: POLICY_SOURCES.selfStudy,
    });
  }
  for (const section of involved) {
    const hint = restrictionHint(section);
    if (hint) notices.push({
      text: `《${section.name}》按名称可能属于${hint}。该类型不在自修申请范围内，请核对课程类型，并确认能否自修另一门冲突课程。`,
      source: POLICY_SOURCES.selfStudy,
    });
  }
  return { conflicts, notices };
}
