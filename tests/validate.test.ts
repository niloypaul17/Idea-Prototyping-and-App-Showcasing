import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ageOn,
  checkBirthDate,
  checkCity,
  checkCode,
  checkConfirm,
  checkEmail,
  checkName,
  checkPassword,
  checkPhone,
  cleanText,
  passwordStrength,
  phoneDigits,
} from '../src/lib/validate.ts'

test('names', () => {
  assert.equal(checkName('Mitu Rahman'), '')
  assert.equal(checkName('মিতু রহমান'), '')
  assert.match(checkName(''), /full name/)
  assert.match(checkName('A'), /too short/)
  assert.match(checkName('<b>x</b>'), /symbols/)
  assert.match(checkName('Mitu 2'), /numbers/)
})

test('emails', () => {
  assert.equal(checkEmail('mitu@gmail.com'), '')
  assert.match(checkEmail('mitu gmail.com'), /spaces/)
  assert.match(checkEmail('mitugmail.com'), /@/)
  assert.match(checkEmail('mitu@gmail'), /dot/)
  assert.match(checkEmail('@gmail.com'), /before the @/)
})

test('13 or older, counted on the exact day', () => {
  assert.equal(ageOn('2013-12-08', '2026-12-07'), 12)
  assert.equal(ageOn('2013-12-07', '2026-12-07'), 13)
  assert.equal(checkBirthDate('2013-12-07', '2026-12-07'), '')
  assert.equal(checkBirthDate('2010-05-01', '2026-12-07'), '', '16 is fine')
  assert.match(checkBirthDate('2013-12-08', '2026-12-07'), /13 years/)
  assert.match(checkBirthDate('2030-01-01', '2026-12-07'), /future/)
  assert.match(checkBirthDate('2001-02-30', '2026-12-07'), /does not exist/)
  assert.match(checkBirthDate('', '2026-12-07'), /Type a real date/)
})

test('Bangladeshi mobile numbers', () => {
  assert.equal(phoneDigits('01712-345678'), '1712345678')
  assert.equal(phoneDigits('+880 1712 345678'), '1712345678')
  assert.equal(checkPhone('1712345678'), '')
  assert.equal(checkPhone('1312345678'), '')
  assert.match(checkPhone('1212345678'), /not a mobile operator/)
  assert.match(checkPhone('2712345678'), /start with 1/)
  assert.match(checkPhone('17123'), /5 more digits/)
})

test('passwords: only strong ones pass', () => {
  assert.equal(passwordStrength('').level, 'empty')
  assert.equal(passwordStrength('abc').level, 'weak')
  assert.equal(passwordStrength('abcdefg1').level, 'moderate')
  assert.equal(passwordStrength('Abcdefg1!').level, 'strong')
  assert.equal(checkPassword('Abcdefg1!'), '')
  assert.match(checkPassword('abcdefg1'), /capital letter and a symbol/)
  assert.equal(checkConfirm('Abcdefg1!', 'Abcdefg1!'), '')
  assert.match(checkConfirm('Abcdefg1!', 'Abcdefg1'), /different/)
})

test('city, code, clean text', () => {
  assert.equal(checkCity('Dhaka', ['Dhaka', 'Sylhet']), '')
  assert.match(checkCity('Dhak', ['Dhaka']), /from the list/)
  assert.equal(checkCity('', ['Dhaka']), '', 'the city is optional')
  assert.equal(checkCode('123456'), '')
  assert.match(checkCode('12345'), /6 digits/)
  assert.equal(cleanText('  <script>hi\u0007  ', 20), 'scripthi')
})
