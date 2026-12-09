export const semester = '2026-2027-2';
export const examples = [
  { code: '34100453', seq: '0', name: '机器学习', teacher: '龙明盛', credits: '3', rawTime: '2-2(全周)', notes: '限:软件学院、未央、无穹、笃实书院、至善41、至善42、至善43学生选课', secondary: false, labUrl: '' },
  { code: '20740124', seq: '0', name: '数据结构与算法', teacher: '邓俊辉', credits: '4', rawTime: '4-6(全周),2-3(全周)', notes: '', secondary: false, labUrl: 'xk.xk_syrwb.do?m=show&p_xnxq=2026-2027-2&p_kch=20740124&p_kxh=0' },
  { code: '30430153', seq: '0', name: '数学物理方程', teacher: '汪忠', credits: '3', rawTime: '2-2(全周)', notes: '', secondary: false, labUrl: '' },
];

export const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function offeringRow(s) {
  return `<tr>${['开课院系', s.code, s.seq, s.name, s.credits, s.teacher, '100', '100', '0', '0', s.rawTime, s.notes, '', '2025', s.secondary ? '是' : '否', '', '是', '', ''].map((value, index) => `<td>${index === 15 && s.labUrl ? `<a href="${escape(s.labUrl)}">实验信息</a>` : `<span class="trunk" title="${escape(value)}">${escape(value)}</span>`}</td>`).join('')}</tr>`;
}

export const offeringHeader = '<tr>' + ['开课院系','课程号','课序号','课程名','学分','主讲教师','本科生课容量','本科生课余量','研究生课容量','研究生课余量','上课时间','选课文字说明','课程特色','年级','是否二级选课','实验信息','重修是否占容量','是否选课时限制','通识选修课组'].map(h => `<td>${h}</td>`).join('') + '</tr>';
