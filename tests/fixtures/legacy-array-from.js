// Reproduce legacy $A semantics: copy indexed entries from an array-like object.
Array.from = function (iterable) {
  var length = iterable.length;
  var result = new Array(length);
  while (length--) result[length] = iterable[length];
  return result;
};
