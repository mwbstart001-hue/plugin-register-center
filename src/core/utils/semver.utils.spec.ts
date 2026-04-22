import {
  SemVer,
  isValidVersion,
  compareVersions,
  bumpVersion,
  getNextVersion,
} from './semver.utils';

describe('SemVer Utils', () => {
  describe('SemVer Class', () => {
    describe('constructor', () => {
      it('should create a valid SemVer instance from a valid version string', () => {
        const semver = new SemVer('1.2.3');
        expect(semver.major).toBe(1);
        expect(semver.minor).toBe(2);
        expect(semver.patch).toBe(3);
      });

      it('should parse prerelease versions', () => {
        const semver = new SemVer('1.2.3-alpha.1');
        expect(semver.major).toBe(1);
        expect(semver.minor).toBe(2);
        expect(semver.patch).toBe(3);
        expect(semver.prerelease).toBe('alpha.1');
      });

      it('should parse build metadata', () => {
        const semver = new SemVer('1.2.3+build.123');
        expect(semver.build).toBe('build.123');
      });

      it('should throw error for invalid version', () => {
        expect(() => new SemVer('invalid')).toThrow('Invalid semantic version: invalid');
      });

      it('should accept v prefix', () => {
        const semver = new SemVer('v1.2.3');
        expect(semver.major).toBe(1);
        expect(semver.minor).toBe(2);
        expect(semver.patch).toBe(3);
      });
    });

    describe('parse', () => {
      it('should parse valid version strings', () => {
        const result = SemVer.parse('1.2.3');
        expect(result).not.toBeNull();
        expect(result?.major).toBe(1);
        expect(result?.minor).toBe(2);
        expect(result?.patch).toBe(3);
      });

      it('should return null for invalid versions', () => {
        expect(SemVer.parse('invalid')).toBeNull();
        expect(SemVer.parse('1.2')).toBeNull();
        expect(SemVer.parse('1')).toBeNull();
        expect(SemVer.parse('')).toBeNull();
      });
    });

    describe('isValid', () => {
      it('should return true for valid versions', () => {
        expect(SemVer.isValid('1.2.3')).toBe(true);
        expect(SemVer.isValid('0.0.1')).toBe(true);
        expect(SemVer.isValid('1.2.3-alpha')).toBe(true);
        expect(SemVer.isValid('1.2.3+build')).toBe(true);
        expect(SemVer.isValid('v1.2.3')).toBe(true);
      });

      it('should return false for invalid versions', () => {
        expect(SemVer.isValid('1.2')).toBe(false);
        expect(SemVer.isValid('invalid')).toBe(false);
        expect(SemVer.isValid('a.b.c')).toBe(false);
      });
    });

    describe('compare', () => {
      it('should return 0 for equal versions', () => {
        expect(SemVer.compare('1.2.3', '1.2.3')).toBe(0);
      });

      it('should return positive number when v1 > v2', () => {
        expect(SemVer.compare('2.0.0', '1.0.0')).toBeGreaterThan(0);
        expect(SemVer.compare('1.1.0', '1.0.0')).toBeGreaterThan(0);
        expect(SemVer.compare('1.0.1', '1.0.0')).toBeGreaterThan(0);
      });

      it('should return negative number when v1 < v2', () => {
        expect(SemVer.compare('1.0.0', '2.0.0')).toBeLessThan(0);
        expect(SemVer.compare('1.0.0', '1.1.0')).toBeLessThan(0);
        expect(SemVer.compare('1.0.0', '1.0.1')).toBeLessThan(0);
      });

      it('should consider prerelease versions lower than release versions', () => {
        expect(SemVer.compare('1.0.0-alpha', '1.0.0')).toBeLessThan(0);
        expect(SemVer.compare('1.0.0', '1.0.0-alpha')).toBeGreaterThan(0);
      });

      it('should compare prerelease identifiers correctly', () => {
        expect(SemVer.compare('1.0.0-alpha.1', '1.0.0-alpha.2')).toBeLessThan(0);
        expect(SemVer.compare('1.0.0-beta', '1.0.0-alpha')).toBeGreaterThan(0);
      });
    });

    describe('sort', () => {
      it('should sort versions in ascending order', () => {
        const versions = ['2.0.0', '1.0.0', '1.5.0', '1.0.1'];
        const sorted = SemVer.sort(versions);
        expect(sorted).toEqual(['1.0.0', '1.0.1', '1.5.0', '2.0.0']);
      });
    });

    describe('sortDescending', () => {
      it('should sort versions in descending order', () => {
        const versions = ['2.0.0', '1.0.0', '1.5.0', '1.0.1'];
        const sorted = SemVer.sortDescending(versions);
        expect(sorted).toEqual(['2.0.0', '1.5.0', '1.0.1', '1.0.0']);
      });
    });

    describe('max', () => {
      it('should return the maximum version', () => {
        const versions = ['1.0.0', '2.0.0', '1.5.0'];
        expect(SemVer.max(versions)).toBe('2.0.0');
      });

      it('should return null for empty array', () => {
        expect(SemVer.max([])).toBeNull();
      });
    });

    describe('increment methods', () => {
      it('should increment major version', () => {
        const semver = new SemVer('1.2.3');
        expect(semver.incrementMajor()).toBe('2.0.0');
      });

      it('should increment minor version', () => {
        const semver = new SemVer('1.2.3');
        expect(semver.incrementMinor()).toBe('1.3.0');
      });

      it('should increment patch version', () => {
        const semver = new SemVer('1.2.3');
        expect(semver.incrementPatch()).toBe('1.2.4');
      });

      it('should increment prerelease version', () => {
        const semver = new SemVer('1.2.3');
        expect(semver.incrementPrerelease('alpha')).toBe('1.2.3-alpha.0');

        const semver2 = new SemVer('1.2.3-alpha.0');
        expect(semver2.incrementPrerelease()).toBe('1.2.3-alpha.1');
      });
    });

    describe('toString', () => {
      it('should convert to string correctly', () => {
        expect(new SemVer('1.2.3').toString()).toBe('1.2.3');
        expect(new SemVer('1.2.3-alpha.1').toString()).toBe('1.2.3-alpha.1');
        expect(new SemVer('1.2.3+build').toString()).toBe('1.2.3+build');
      });
    });
  });

  describe('Helper Functions', () => {
    describe('isValidVersion', () => {
      it('should validate versions correctly', () => {
        expect(isValidVersion('1.2.3')).toBe(true);
        expect(isValidVersion('invalid')).toBe(false);
      });
    });

    describe('compareVersions', () => {
      it('should compare versions correctly', () => {
        expect(compareVersions('1.0.0', '2.0.0')).toBeLessThan(0);
        expect(compareVersions('2.0.0', '1.0.0')).toBeGreaterThan(0);
        expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
      });
    });

    describe('bumpVersion', () => {
      it('should bump major version', () => {
        expect(bumpVersion('1.2.3', 'major')).toBe('2.0.0');
      });

      it('should bump minor version', () => {
        expect(bumpVersion('1.2.3', 'minor')).toBe('1.3.0');
      });

      it('should bump patch version', () => {
        expect(bumpVersion('1.2.3', 'patch')).toBe('1.2.4');
      });

      it('should bump prerelease version', () => {
        expect(bumpVersion('1.2.3', 'prerelease', 'alpha')).toBe('1.2.3-alpha.0');
      });

      it('should throw error for invalid version', () => {
        expect(() => bumpVersion('invalid', 'patch')).toThrow('Invalid version: invalid');
      });
    });

    describe('getNextVersion', () => {
      it('should return 1.0.0 for empty versions', () => {
        expect(getNextVersion([], 'patch')).toBe('1.0.0');
      });

      it('should bump patch version by default', () => {
        expect(getNextVersion(['1.0.0'], 'patch')).toBe('1.0.1');
      });

      it('should bump minor version', () => {
        expect(getNextVersion(['1.0.0', '1.1.0'], 'minor')).toBe('1.2.0');
      });

      it('should bump major version', () => {
        expect(getNextVersion(['1.0.0', '2.0.0'], 'major')).toBe('3.0.0');
      });

      it('should use max version from list', () => {
        expect(getNextVersion(['1.0.0', '2.0.0', '1.5.0'], 'patch')).toBe('2.0.1');
      });
    });
  });
});
