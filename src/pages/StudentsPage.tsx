import React, { useMemo, useState } from 'react';
import { BookOpen, Edit3, Info, Search, UserPlus, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { StudentMember } from '../types/library';

export const StudentsPage: React.FC = () => {
  const { state, addStudent, updateStudent, isTransactionOverdue, navigateTo } =
    useLibrary();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    state.students[0]?.id || null
  );

  // Add / Edit form state
  const [editingStudent, setEditingStudent] = useState<StudentMember | null>(null);
  const [customId, setCustomId] = useState('');
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [contact, setContact] = useState('');

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.students;
    return state.students.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.grade.toLowerCase().includes(q)
    );
  }, [state.students, searchQuery]);

  const selectedStudent =
    state.students.find((s) => s.id === selectedStudentId) || null;

  const selectedStudentTx = useMemo(() => {
    if (!selectedStudent) return [];
    return state.transactions.filter((t) => t.studentId === selectedStudent.id);
  }, [selectedStudent, state.transactions]);

  const startEdit = (student: StudentMember) => {
    setEditingStudent(student);
    setCustomId(student.id);
    setName(student.name);
    setGrade(student.grade);
    setContact(student.contact || '');
  };

  const cancelEdit = () => {
    setEditingStudent(null);
    setCustomId('');
    setName('');
    setGrade('');
    setContact('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingStudent) {
      updateStudent(editingStudent.id, {
        name: name.trim(),
        grade: grade.trim(),
        contact: contact.trim(),
      });
      cancelEdit();
    } else {
      const created = addStudent({ customId, name, grade, contact });
      if (created) {
        setSelectedStudentId(created.id);
        cancelEdit();
      }
    }
  };

  const demoCount = state.students.filter((s) => s.isDemo).length;

  return (
    <div className="space-y-6">
      {demoCount > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-[#D8E5E5] bg-[#F2F8F8] p-4 text-xs text-[#102036]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" />
          <p className="leading-relaxed">
            <strong>Demonstration Member Data Notice:</strong> {demoCount} sample student records
            are clearly labelled with <span className="font-mono">(Demo)</span> for testing issue
            and return workflows. They are demonstration placeholders, not actual St. Dominic&apos;s
            student enrolments.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Add / Edit Student Form */}
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 lg:col-span-4 h-fit">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-[#0D7377]" />
              <h2 className="font-serif text-lg font-bold text-[#0F2342]">
                {editingStudent ? 'Edit Student Member' : 'Register Student Member'}
              </h2>
            </div>
            {editingStudent && (
              <button
                type="button"
                onClick={cancelEdit}
                className="text-xs text-slate-500 hover:text-slate-800"
                aria-label="Cancel editing"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="stu-id" className="mb-1 block text-xs font-medium text-slate-700">
                Student ID (optional; auto-generated if blank)
              </label>
              <input
                id="stu-id"
                type="text"
                disabled={Boolean(editingStudent)}
                value={customId}
                onChange={(e) => setCustomId(e.target.value)}
                placeholder="e.g. STU-2026-101"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 font-mono text-sm disabled:bg-slate-100 focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="stu-name" className="mb-1 block text-xs font-medium text-slate-700">
                Student Full Name *
              </label>
              <input
                id="stu-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="stu-grade" className="mb-1 block text-xs font-medium text-slate-700">
                Class / Grade *
              </label>
              <input
                id="stu-grade"
                type="text"
                required
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                placeholder="e.g. Class 8A"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="stu-contact" className="mb-1 block text-xs font-medium text-slate-700">
                Contact Information (Optional)
              </label>
              <input
                id="stu-contact"
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Parent phone or email (optional)"
                className="w-full rounded-lg border border-[#DCD6C8] bg-white px-3 py-2 text-sm focus:border-[#0D7377] focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#0D7377] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0A5C60]"
              >
                {editingStudent ? 'Save Changes' : 'Add Member'}
              </button>
              {editingStudent && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-lg border border-[#DCD6C8] bg-white px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Right: Members Directory & Borrowing History */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#0F2342]">
                  Registered Members ({state.students.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Select any student to inspect currently borrowed books and full history.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, name, or class..."
                  aria-label="Search students"
                  className="w-full rounded-lg border border-[#DCD6C8] bg-[#FAF8F4] py-2 pl-9 pr-3 text-xs focus:border-[#0D7377] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#DCD6C8] bg-[#FAF8F4] p-8 text-center">
                <p className="text-sm font-medium text-[#0F2342]">No student members found</p>
                <p className="mt-1 text-xs text-slate-500">
                  Register a student using the form on the left.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Student ID</th>
                      <th className="px-3 py-2.5">Name</th>
                      <th className="px-3 py-2.5">Class / Grade</th>
                      <th className="px-3 py-2.5 text-right">Active Loans</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {filteredStudents.map((stu) => {
                      const activeCount = state.transactions.filter(
                        (t) => t.studentId === stu.id && t.status === 'Issued'
                      ).length;
                      const isSelected = stu.id === selectedStudent?.id;

                      return (
                        <tr
                          key={stu.id}
                          className={`transition-colors ${
                            isSelected ? 'bg-[#F2F8F8]' : 'hover:bg-[#FAF8F4]'
                          }`}
                        >
                          <td className="px-3 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                            {stu.id}
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedStudentId(stu.id)}
                              className="font-semibold text-[#0F2342] hover:text-[#0D7377] text-left"
                            >
                              {stu.name}
                            </button>
                            {stu.isDemo && (
                              <p className="text-[11px] text-slate-500">Demonstration record</p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">{stu.grade}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                            {activeCount}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedStudentId(stu.id)}
                              className="mr-3 font-medium text-[#0D7377] hover:underline"
                            >
                              History
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(stu)}
                              className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#0F2342]"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Selected Student Borrowing Detail */}
          {selectedStudent && (
            <section className="rounded-xl border border-[#E6E1D6] bg-white p-6 space-y-4">
              <div className="flex flex-col justify-between gap-2 border-b border-[#EFECE4] pb-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs text-slate-500">
                    Member Profile · {selectedStudent.id} · Registered {selectedStudent.registeredAt}
                    {selectedStudent.isDemo ? ' · Demonstration Record' : ''}
                  </p>
                  <h3 className="mt-0.5 font-serif text-lg font-bold text-[#0F2342]">
                    {selectedStudent.name} — {selectedStudent.grade}
                  </h3>
                  {selectedStudent.contact && (
                    <p className="text-xs text-slate-500">Contact: {selectedStudent.contact}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('issue-return')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2342] px-3 py-2 text-xs font-medium text-white hover:bg-[#1B365D] self-start whitespace-nowrap"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Issue Book to Student
                </button>
              </div>

              {selectedStudentTx.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No borrowing history recorded for this student yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E6E1D6] bg-[#FAF8F4] text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Book Title</th>
                        <th className="px-3 py-2">Issue Date</th>
                        <th className="px-3 py-2">Due Date</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
                      {selectedStudentTx.map((tx) => {
                        const book = state.books.find((b) => b.id === tx.bookId);
                        const overdue = isTransactionOverdue(tx);
                        return (
                          <tr key={tx.id}>
                            <td className="px-3 py-2 font-medium text-[#0F2342]">
                              {book?.title || `Book #${tx.bookId}`}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums">{tx.issueDate}</td>
                            <td className="px-3 py-2 font-mono tabular-nums">{tx.dueDate}</td>
                            <td
                              className={`px-3 py-2 font-semibold ${
                                tx.status === 'Returned'
                                  ? 'text-[#15803D]'
                                  : overdue
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#B45309]'
                              }`}
                            >
                              {tx.status === 'Returned'
                                ? `Returned (${tx.returnDate})`
                                : overdue
                                ? 'Overdue'
                                : 'Currently Borrowed'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
